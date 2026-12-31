import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function firstRow<T>(rows: unknown): T | undefined {
  if (!Array.isArray(rows)) return undefined;
  return rows[0] as T | undefined;
}

const roles = ["owner", "admin", "manager", "aquaculture_specialist"];
const num = (v: unknown) => v === "" || v == null ? null : Number(v);
const finite = (v: number | null) => v === null || Number.isFinite(v);

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const [feed, water, mortality] = await Promise.all([
    sql`SELECT f.id, f.cycle_id, c.name AS cycle_name, p.name AS pond_name,
      f.fed_at, f.feed_name, f.feed_percentage, f.quantity_kg, f.unit_cost_egp, f.notes
      FROM feed_logs f JOIN production_cycles c ON c.id=f.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
      ORDER BY f.fed_at DESC LIMIT 100`,
    sql`SELECT w.id, w.pond_id, p.name AS pond_name, w.measured_at,
      w.temperature_c, w.dissolved_oxygen_mg_l, w.ph, w.ammonia_mg_l,
      w.nitrite_mg_l, w.salinity_ppt, w.ec_ms_cm, w.turbidity_ntu, w.measured_by, w.notes
      FROM water_measurements w JOIN ponds p ON p.id=w.pond_id
      WHERE p.farm_id=${farmId} ORDER BY w.measured_at DESC LIMIT 100`,
    sql`SELECT m.id, m.cycle_id, c.name AS cycle_name, p.name AS pond_name,
      m.occurred_at, m.fish_count, m.suspected_cause, m.notes,
      mw.weighed_fish_count, mw.weighed_weight_kg
      FROM mortality_logs m
      LEFT JOIN mortality_weight_records mw ON mw.mortality_log_id=m.id
      JOIN production_cycles c ON c.id=m.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
      ORDER BY m.occurred_at DESC LIMIT 100`
  ]);
  return NextResponse.json({ data: { feed, water, mortality } });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const type = body?.type;
  if (!farmId || !["feed", "water", "mortality"].includes(type)) {
    return NextResponse.json({ error: "المزرعة ونوع السجل مطلوبان" }, { status: 400 });
  }
  const access = await requireFarmAccess(farmId, roles);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية إضافة سجلات التشغيل" }, { status: 403 });
  const sql = getDb();

  if (type === "feed") {
    const cycleId = typeof body.cycleId === "string" ? body.cycleId : "";
    const feedName = typeof body.feedName === "string" ? body.feedName.trim() : "";
    const quantity = num(body.quantityKg);
    const percentage = num(body.feedPercentage);
    const cost = num(body.unitCostEgp);
    if (!cycleId || !feedName || feedName.length > 120 || quantity === null || !Number.isFinite(quantity) || quantity <= 0 ||
        !finite(percentage) || (percentage !== null && (percentage < 0 || percentage > 100)) ||
        !finite(cost) || (cost !== null && cost < 0)) {
      return NextResponse.json({ error: "راجع نوع العلف والكمية والنسب والتكلفة" }, { status: 400 });
    }
    const rows = await sql`INSERT INTO feed_logs
      (cycle_id, feed_name, feed_percentage, quantity_kg, unit_cost_egp, notes)
      SELECT c.id, ${feedName}, ${percentage}, ${quantity}, ${cost},
        ${typeof body.notes === "string" ? body.notes.slice(0,1500) : null}
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
      WHERE c.id=${cycleId} AND p.farm_id=${farmId} AND c.status='active'
      RETURNING id, cycle_id, fed_at, feed_name, feed_percentage, quantity_kg, unit_cost_egp, notes`;
    if (!firstRow(rows)) return NextResponse.json({ error: "دورة التربية غير موجودة أو غير نشطة في هذه المزرعة" }, { status: 404 });
    return NextResponse.json({ data: firstRow(rows) }, { status: 201 });
  }

  if (type === "water") {
    const pondId = typeof body.pondId === "string" ? body.pondId : "";
    const temperature = num(body.temperatureC), oxygen = num(body.dissolvedOxygenMgL);
    const ph = num(body.ph), ammonia = num(body.ammoniaMgL), nitrite = num(body.nitriteMgL), salinity = num(body.salinityPpt), ec = num(body.ecMsCm), turbidity = num(body.turbidityNtu);
    const values = [temperature, oxygen, ph, ammonia, nitrite, salinity, ec, turbidity];
    const measuredAt = body.measuredAt ? new Date(body.measuredAt) : new Date();
    if (!pondId || values.every(v => v === null) || !values.every(finite) ||
        (temperature !== null && (temperature < -2 || temperature > 50)) ||
        (oxygen !== null && (oxygen < 0 || oxygen > 50)) ||
        (ph !== null && (ph < 0 || ph > 14)) ||
        (ammonia !== null && ammonia < 0) || (nitrite !== null && nitrite < 0) ||
        (salinity !== null && salinity < 0) || (ec !== null && (ec < 0 || ec > 200)) ||
        (turbidity !== null && (turbidity < 0 || turbidity > 100000)) || !Number.isFinite(measuredAt.getTime()) || measuredAt.getTime() > Date.now()+300000 || measuredAt.getTime() < Date.now()-30*86400000) {
      return NextResponse.json({ error: "أدخل قراءة واحدة على الأقل وتأكد من صحة القيم" }, { status: 400 });
    }
    const rows = await sql`INSERT INTO water_measurements
      (pond_id, measured_at, temperature_c, dissolved_oxygen_mg_l, ph, ammonia_mg_l, nitrite_mg_l, salinity_ppt, ec_ms_cm, turbidity_ntu, measured_by, notes)
      SELECT p.id, ${measuredAt.toISOString()}, ${temperature}, ${oxygen}, ${ph}, ${ammonia}, ${nitrite}, ${salinity}, ${ec}, ${turbidity},
        ${typeof body.measuredBy === "string" ? body.measuredBy.slice(0,120) : null},
        ${typeof body.notes === "string" ? body.notes.slice(0,1500) : null}
      FROM ponds p WHERE p.id=${pondId} AND p.farm_id=${farmId} AND p.status <> 'inactive'
      RETURNING id, pond_id, measured_at, temperature_c, dissolved_oxygen_mg_l, ph, ammonia_mg_l, nitrite_mg_l, salinity_ppt, ec_ms_cm, turbidity_ntu, measured_by, notes`;
    if (!firstRow(rows)) return NextResponse.json({ error: "الحوض غير موجود أو غير نشط في هذه المزرعة" }, { status: 404 });
    return NextResponse.json({ data: firstRow(rows) }, { status: 201 });
  }

  const cycleId = typeof body.cycleId === "string" ? body.cycleId : "";
  const fishCount = Number(body.fishCount);
  const cause = typeof body.suspectedCause === "string" ? body.suspectedCause.trim().slice(0,200) : null;
  if (!cycleId || !Number.isSafeInteger(fishCount) || fishCount <= 0) {
    return NextResponse.json({ error: "حدد دورة التربية وعدد الأسماك النافقة بشكل صحيح" }, { status: 400 });
  }
  const weighedFishCount = body.weighedFishCount === "" || body.weighedFishCount == null ? null : Number(body.weighedFishCount);
  const weighedWeightKg = body.weighedWeightKg === "" || body.weighedWeightKg == null ? null : Number(body.weighedWeightKg);
  const hasWeight = weighedFishCount !== null || weighedWeightKg !== null;
  if (hasWeight && (!Number.isSafeInteger(weighedFishCount) || weighedFishCount! <= 0 ||
      weighedFishCount! > fishCount || !Number.isFinite(weighedWeightKg) || weighedWeightKg! <= 0)) {
    return NextResponse.json({ error: "أدخل عدد الأسماك التي تم وزنها ووزنها الإجمالي بشكل صحيح، ويجب ألا يتجاوز العدد إجمالي النفوق" }, { status: 400 });
  }
  const rows = await sql`
    WITH new_mortality AS (
      INSERT INTO mortality_logs (cycle_id, fish_count, suspected_cause, notes)
      SELECT c.id, ${fishCount}, ${cause},
        ${typeof body.notes === "string" ? body.notes.slice(0,1500) : null}
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
      WHERE c.id=${cycleId} AND p.farm_id=${farmId} AND c.status='active'
      RETURNING id, cycle_id, occurred_at, fish_count, suspected_cause, notes
    ), weight_record AS (
      INSERT INTO mortality_weight_records (mortality_log_id, weighed_fish_count, weighed_weight_kg)
      SELECT id, ${weighedFishCount}, ${weighedWeightKg} FROM new_mortality
      WHERE ${hasWeight}
      RETURNING mortality_log_id, weighed_fish_count, weighed_weight_kg
    )
    SELECT m.*, w.weighed_fish_count, w.weighed_weight_kg
    FROM new_mortality m LEFT JOIN weight_record w ON w.mortality_log_id=m.id
  `;
  if (!firstRow(rows)) return NextResponse.json({ error: "دورة التربية غير موجودة أو غير نشطة في هذه المزرعة" }, { status: 404 });
  return NextResponse.json({ data: firstRow(rows) }, { status: 201 });
}
