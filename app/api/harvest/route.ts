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
const uuid = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const validDate = (v: unknown): v is string =>
  typeof v === "string" && !Number.isNaN(Date.parse(v));

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!uuid(farmId)) return NextResponse.json({ error: "معرّف المزرعة غير صحيح" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const rows = await sql`
    SELECT h.id, h.cycle_id, c.name AS cycle_name, p.name AS pond_name,
      h.harvested_at, h.harvested_fish_count, h.harvested_weight_kg,
      h.rejected_fish_count, h.rejected_weight_kg, h.notes
    FROM harvest_records h
    JOIN production_cycles c ON c.id=h.cycle_id
    JOIN ponds p ON p.id=c.pond_id
    WHERE p.farm_id=${farmId}
    ORDER BY h.harvested_at DESC LIMIT 250
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = body?.farmId;
  const cycleId = body?.cycleId;
  const fishCount = Number(body?.harvestedFishCount);
  const weightKg = Number(body?.harvestedWeightKg);
  const rejectedFish = body?.rejectedFishCount === "" || body?.rejectedFishCount == null ? 0 : Number(body.rejectedFishCount);
  const rejectedKg = body?.rejectedWeightKg === "" || body?.rejectedWeightKg == null ? 0 : Number(body.rejectedWeightKg);
  const harvestedAt = body?.harvestedAt || null;
  if (!uuid(farmId) || !uuid(cycleId) ||
      !Number.isSafeInteger(fishCount) || fishCount <= 0 ||
      !Number.isFinite(weightKg) || weightKg <= 0 ||
      !Number.isSafeInteger(rejectedFish) || rejectedFish < 0 || rejectedFish > fishCount ||
      !Number.isFinite(rejectedKg) || rejectedKg < 0 || rejectedKg > weightKg ||
      (harvestedAt !== null && !validDate(harvestedAt))) {
    return NextResponse.json({ error: "راجع الدورة وعدد ووزن الحصاد والكمية المستبعدة والتاريخ" }, { status: 400 });
  }
  const access = await requireFarmAccess(farmId, roles);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية تسجيل الحصاد" }, { status: 403 });
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,1500) : null;
  const sql = getDb();
  const rows = await sql`
    INSERT INTO harvest_records
      (cycle_id, harvested_at, harvested_fish_count, harvested_weight_kg,
       rejected_fish_count, rejected_weight_kg, notes)
    SELECT c.id, COALESCE(${harvestedAt}::timestamptz,now()), ${fishCount}, ${weightKg},
      ${rejectedFish}, ${rejectedKg}, ${notes}
    FROM production_cycles c
    JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId}
      AND c.status <> 'cancelled'
    RETURNING id, cycle_id, harvested_at, harvested_fish_count,
      harvested_weight_kg, rejected_fish_count, rejected_weight_kg, notes
  `;
  if (!firstRow(rows)) return NextResponse.json({ error: "الدورة غير موجودة في هذه المزرعة أو ملغاة" }, { status: 404 });
  return NextResponse.json({ data: firstRow(rows) }, { status: 201 });
}
