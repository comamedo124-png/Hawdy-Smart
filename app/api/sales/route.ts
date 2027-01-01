import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roles = ["owner", "admin", "manager", "aquaculture_specialist"];
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!uuid(farmId)) return NextResponse.json({ error: "معرّف المزرعة غير صحيح" }, { status: 400 });
  if (!await requireFarmAccess(farmId)) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const rows = await sql`
    SELECT s.id, s.cycle_id, c.name AS cycle_name, p.name AS pond_name,
      s.sale_date, s.buyer_name, s.quantity_kg, s.unit_price_egp,
      COALESCE(s.total_amount_egp, s.quantity_kg*s.unit_price_egp) AS total_amount_egp,
      s.notes
    FROM sales s
    LEFT JOIN production_cycles c ON c.id=s.cycle_id
    LEFT JOIN ponds p ON p.id=c.pond_id
    WHERE s.farm_id=${farmId}
    ORDER BY s.sale_date DESC, s.created_at DESC
    LIMIT 250
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = body?.farmId;
  const cycleId = body?.cycleId;
  const quantityKg = Number(body?.quantityKg);
  const unitPriceEgp = Number(body?.unitPriceEgp);
  const saleDate = body?.saleDate || null;
  const buyerName = typeof body?.buyerName === "string" ? body.buyerName.trim().slice(0,160) : null;
  const notes = typeof body?.notes === "string" ? body.notes.trim().slice(0,1200) : null;
  if (!uuid(farmId) || !uuid(cycleId) || !Number.isFinite(quantityKg) || quantityKg <= 0 ||
      !Number.isFinite(unitPriceEgp) || unitPriceEgp < 0 ||
      (saleDate !== null && (typeof saleDate !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(saleDate) || Number.isNaN(Date.parse(saleDate))))) {
    return NextResponse.json({ error: "راجع الدورة والكمية وسعر البيع والتاريخ" }, { status: 400 });
  }
  if (!await requireFarmAccess(farmId, roles)) return NextResponse.json({ error: "لا تملك صلاحية تسجيل المبيعات" }, { status: 403 });
  const sql = getDb();
  const rows = await sql`
    WITH locked_cycle AS (
      SELECT c.id
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
      WHERE c.id=${cycleId} AND p.farm_id=${farmId} AND c.status <> 'cancelled'
      FOR UPDATE OF c
    ),
    capacity AS (
      SELECT COALESCE(SUM(h.harvested_weight_kg-h.rejected_weight_kg),0) AS net_harvested_kg
      FROM harvest_records h WHERE h.cycle_id=(SELECT id FROM locked_cycle)
    ),
    sold AS (
      SELECT COALESCE(SUM(s.quantity_kg),0) AS sold_kg
      FROM sales s WHERE s.cycle_id=(SELECT id FROM locked_cycle)
    )
    INSERT INTO sales (farm_id, cycle_id, sale_date, buyer_name, quantity_kg, unit_price_egp, total_amount_egp, notes)
    SELECT ${farmId}, c.id, COALESCE(${saleDate}::date,CURRENT_DATE), ${buyerName},
      ${quantityKg}, ${unitPriceEgp}, ${quantityKg * unitPriceEgp}, ${notes}
    FROM locked_cycle c, capacity, sold
    WHERE ${quantityKg} <= GREATEST(0,capacity.net_harvested_kg-sold.sold_kg)
    RETURNING id, cycle_id, sale_date, buyer_name, quantity_kg, unit_price_egp, total_amount_egp, notes
  `;
  if (!rows[0]) {
    const exists = await sql`
      SELECT c.id,
        COALESCE((SELECT SUM(h.harvested_weight_kg-h.rejected_weight_kg) FROM harvest_records h WHERE h.cycle_id=c.id),0) AS net_harvested_kg,
        COALESCE((SELECT SUM(s.quantity_kg) FROM sales s WHERE s.cycle_id=c.id),0) AS sold_kg
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
      WHERE c.id=${cycleId} AND p.farm_id=${farmId}
    `;
    if (!exists.length) return NextResponse.json({ error: "الدورة غير موجودة في هذه المزرعة أو ملغاة" }, { status: 404 });
    const available = Math.max(0, Number(exists[0].net_harvested_kg)-Number(exists[0].sold_kg));
    return NextResponse.json({ error: `الكمية تتجاوز الوزن الصافي المتاح للبيع. المتاح حاليًا ${available.toFixed(2)} كجم` }, { status: 409 });
  }
  return NextResponse.json({ data: rows[0] }, { status: 201 });
}
