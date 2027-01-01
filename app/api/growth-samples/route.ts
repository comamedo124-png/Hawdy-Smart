import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const roles = ["owner", "admin", "manager", "aquaculture_specialist"];

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  const cycleId = request.nextUrl.searchParams.get("cycleId") || "";
  if (!farmId || !cycleId) return NextResponse.json({ error: "المزرعة ودورة التربية مطلوبتان" }, { status: 400 });
  if (!await requireFarmAccess(farmId)) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const sql = getDb();
  const populationRows = await sql`
    SELECT GREATEST(0, c.initial_fish_count
      - COALESCE((SELECT SUM(m.fish_count) FROM mortality_logs m WHERE m.cycle_id=c.id),0)
      - COALESCE((SELECT SUM(h.harvested_fish_count) FROM harvest_records h WHERE h.cycle_id=c.id),0)
    ) AS estimated_remaining
    FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId} AND c.status='active'
    LIMIT 1
  `;
  if (!populationRows[0]) return NextResponse.json({ error: "الدورة غير موجودة أو غير نشطة في هذه المزرعة" }, { status: 404 });
  if (count > Number(populationRows[0].estimated_remaining)) return NextResponse.json({ error: "عدد أسماك العينة أكبر من العدد المتبقي التقديري في الدورة" }, { status: 400 });
  const rows = await sql`
    SELECT g.id, g.cycle_id, g.sampled_at, g.sampled_fish_count,
      g.average_weight_g, g.min_weight_g, g.max_weight_g, g.notes,
      c.initial_fish_count, c.initial_avg_weight_g, c.stocking_date
    FROM growth_samples g
    JOIN production_cycles c ON c.id=g.cycle_id
    JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId}
    ORDER BY g.sampled_at DESC LIMIT 100
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const cycleId = typeof body?.cycleId === "string" ? body.cycleId : "";
  const count = Number(body?.sampledFishCount);
  const avg = Number(body?.averageWeightG);
  const min = body?.minWeightG == null || body.minWeightG === "" ? null : Number(body.minWeightG);
  const max = body?.maxWeightG == null || body.maxWeightG === "" ? null : Number(body.maxWeightG);
  const sampledAt = body?.sampledAt ? new Date(body.sampledAt) : new Date();
  if (!farmId || !cycleId || !Number.isSafeInteger(count) || count <= 0 ||
      !Number.isFinite(avg) || avg <= 0 ||
      (min !== null && (!Number.isFinite(min) || min <= 0)) ||
      (max !== null && (!Number.isFinite(max) || max <= 0)) ||
      (min !== null && min > avg) || (max !== null && max < avg) ||
      !Number.isFinite(sampledAt.getTime()) || sampledAt.getTime() > Date.now()+300000 ||
      sampledAt.getTime() < Date.now()-365*86400000) {
    return NextResponse.json({ error: "راجع عدد الأسماك ومتوسط الوزن والحدود والتاريخ" }, { status: 400 });
  }
  if (!await requireFarmAccess(farmId, roles)) return NextResponse.json({ error: "لا تملك صلاحية تسجيل عينة نمو" }, { status: 403 });
  const sql = getDb();
  const rows = await sql`
    INSERT INTO growth_samples
      (cycle_id, sampled_at, sampled_fish_count, average_weight_g, min_weight_g, max_weight_g, notes)
    SELECT c.id, ${sampledAt.toISOString()}, ${count}, ${avg}, ${min}, ${max},
      ${typeof body.notes === "string" ? body.notes.slice(0,1500) : null}
    FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId} AND c.status='active'
    RETURNING id, cycle_id, sampled_at, sampled_fish_count, average_weight_g, min_weight_g, max_weight_g, notes
  `;
  if (!rows[0]) return NextResponse.json({ error: "الدورة غير موجودة أو غير نشطة في هذه المزرعة" }, { status: 404 });
  return NextResponse.json({ data: rows[0] }, { status: 201 });
}
