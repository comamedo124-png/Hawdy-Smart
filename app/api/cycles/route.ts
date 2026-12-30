import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function firstRow<T>(rows: unknown): T | undefined {
  if (!Array.isArray(rows)) return undefined;
  return rows[0] as T | undefined;
}

const validDate = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const validStatus = (value: unknown): value is "active" | "completed" | "cancelled" =>
  value === "active" || value === "completed" || value === "cancelled";

function validate(body: any) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const species = typeof body?.species === "string" ? body.species.trim() : "";
  const stockingDate = body?.stockingDate;
  const expectedHarvestDate = body?.expectedHarvestDate || null;
  const initialFishCount = Number(body?.initialFishCount);
  const initialAvgWeightG = body?.initialAvgWeightG === "" || body?.initialAvgWeightG == null
    ? null : Number(body.initialAvgWeightG);
  if (!name || name.length > 120 || !species || species.length > 100 || !validDate(stockingDate) ||
      (expectedHarvestDate !== null && (!validDate(expectedHarvestDate) || expectedHarvestDate < stockingDate)) ||
      !Number.isSafeInteger(initialFishCount) || initialFishCount < 0 ||
      (initialAvgWeightG !== null && (!Number.isFinite(initialAvgWeightG) || initialAvgWeightG < 0))) {
    return { error: "راجع اسم الدورة والنوع والتواريخ والأعداد والأوزان المدخلة" } as const;
  }
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0, 2000) : null;
  const status = body?.status === undefined ? "active" : body.status;
  if (!validStatus(status)) return { error: "حالة دورة التربية غير صحيحة" } as const;
  return { value: { name, species, stockingDate, expectedHarvestDate, initialFishCount, initialAvgWeightG, notes, status } } as const;
}

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const pondId = request.nextUrl.searchParams.get("pondId");
  const sql = getDb();
  const rows = await sql`
    SELECT c.id, c.pond_id, p.name AS pond_name, c.name, c.species,
           c.stocking_date, c.expected_harvest_date, c.initial_fish_count,
           c.initial_avg_weight_g, c.status, c.notes, c.created_at, c.updated_at
    FROM production_cycles c
    JOIN ponds p ON p.id = c.pond_id
    WHERE p.farm_id = ${farmId}
      AND (${pondId}::uuid IS NULL OR c.pond_id = ${pondId}::uuid)
    ORDER BY c.stocking_date DESC, c.created_at DESC
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const pondId = typeof body?.pondId === "string" ? body.pondId : "";
  if (!farmId || !pondId) return NextResponse.json({ error: "المزرعة والحوض مطلوبان" }, { status: 400 });
  const access = await requireFarmAccess(farmId, ["owner", "admin", "manager", "aquaculture_specialist"]);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية إضافة دورة تربية" }, { status: 403 });
  const checked = validate(body);
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  const v = checked.value;
  const sql = getDb();
  const rows = await sql`
    INSERT INTO production_cycles
      (pond_id, name, species, stocking_date, expected_harvest_date,
       initial_fish_count, initial_avg_weight_g, status, notes)
    SELECT p.id, ${v.name}, ${v.species}, ${v.stockingDate},
      ${v.expectedHarvestDate}, ${v.initialFishCount}, ${v.initialAvgWeightG},
      ${v.status}, ${v.notes}
    FROM ponds p
    WHERE p.id = ${pondId} AND p.farm_id = ${farmId} AND p.status <> 'inactive'
    RETURNING id, pond_id, name, species, stocking_date, expected_harvest_date,
      initial_fish_count, initial_avg_weight_g, status, notes, created_at
  `;
  if (!firstRow(rows)) return NextResponse.json({ error: "الحوض غير موجود أو غير نشط في هذه المزرعة" }, { status: 404 });
  return NextResponse.json({ data: firstRow(rows) }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const cycleId = typeof body?.cycleId === "string" ? body.cycleId : "";
  if (!farmId || !cycleId) return NextResponse.json({ error: "المزرعة والدورة مطلوبان" }, { status: 400 });
  const access = await requireFarmAccess(farmId, ["owner", "admin", "manager", "aquaculture_specialist"]);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية تعديل دورة التربية" }, { status: 403 });
  const checked = validate(body);
  if ("error" in checked) return NextResponse.json({ error: checked.error }, { status: 400 });
  const v = checked.value;
  const sql = getDb();
  const rows = await sql`
    UPDATE production_cycles c SET
      name = ${v.name}, species = ${v.species}, stocking_date = ${v.stockingDate},
      expected_harvest_date = ${v.expectedHarvestDate},
      initial_fish_count = ${v.initialFishCount}, initial_avg_weight_g = ${v.initialAvgWeightG},
      status = ${v.status}, notes = ${v.notes}, updated_at = now()
    WHERE c.id = ${cycleId}
      AND EXISTS (SELECT 1 FROM ponds p WHERE p.id = c.pond_id AND p.farm_id = ${farmId})
    RETURNING c.id, c.pond_id, c.name, c.species, c.stocking_date,
      c.expected_harvest_date, c.initial_fish_count, c.initial_avg_weight_g,
      c.status, c.notes, c.updated_at
  `;
  if (!firstRow(rows)) return NextResponse.json({ error: "الدورة غير موجودة في هذه المزرعة" }, { status: 404 });
  return NextResponse.json({ data: firstRow(rows) });
}
