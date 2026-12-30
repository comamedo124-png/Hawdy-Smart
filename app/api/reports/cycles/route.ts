import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const rows = await sql`
    SELECT c.id, c.name AS cycle_name, c.species, c.status, c.stocking_date,
      c.initial_fish_count, c.initial_avg_weight_g, p.id AS pond_id, p.name AS pond_name,
      COALESCE(f.feed_kg,0)::numeric AS feed_kg,
      COALESCE(f.feed_cost_egp,0)::numeric AS feed_cost_egp,
      COALESCE(f.uncosted_feed_entries,0)::integer AS uncosted_feed_entries,
      COALESCE(e.expenses_egp,0)::numeric AS cycle_expenses_egp,
      COALESCE(m.dead_fish,0)::bigint AS dead_fish,
      COALESCE(s.sold_kg,0)::numeric AS sold_kg,
      COALESCE(s.revenue_egp,0)::numeric AS revenue_egp,
      COALESCE(h.harvested_fish_count,0)::bigint AS harvested_fish_count,
      COALESCE(h.harvested_weight_kg,0)::numeric AS harvested_weight_kg,
      COALESCE(h.rejected_fish_count,0)::bigint AS rejected_fish_count,
      COALESCE(h.rejected_weight_kg,0)::numeric AS rejected_weight_kg,
      GREATEST(COALESCE(h.harvested_weight_kg,0)-COALESCE(h.rejected_weight_kg,0),0)::numeric AS net_harvested_weight_kg,
      CASE WHEN COALESCE(h.harvested_weight_kg,0)-COALESCE(h.rejected_weight_kg,0) > 0 AND COALESCE(f.uncosted_feed_entries,0)=0
        THEN (COALESCE(f.feed_cost_egp,0)+COALESCE(e.expenses_egp,0))/(h.harvested_weight_kg-COALESCE(h.rejected_weight_kg,0))
        ELSE NULL END AS recorded_cost_per_harvested_kg_egp,
      (COALESCE(f.feed_cost_egp,0)+COALESCE(e.expenses_egp,0))::numeric AS recorded_direct_cost_egp,
      CASE WHEN COALESCE(f.uncosted_feed_entries,0)=0
        THEN (COALESCE(s.revenue_egp,0)-COALESCE(f.feed_cost_egp,0)-COALESCE(e.expenses_egp,0))::numeric
        ELSE NULL END AS contribution_egp
    FROM production_cycles c
    JOIN ponds p ON p.id=c.pond_id
    LEFT JOIN LATERAL (
      SELECT sum(fl.quantity_kg) AS feed_kg,
        sum(fl.quantity_kg*fl.unit_cost_egp) AS feed_cost_egp,
        count(*) FILTER (WHERE fl.unit_cost_egp IS NULL) AS uncosted_feed_entries
      FROM feed_logs fl WHERE fl.cycle_id=c.id
    ) f ON true
    LEFT JOIN LATERAL (
      SELECT sum(ex.amount_egp) AS expenses_egp
      FROM expenses ex WHERE ex.cycle_id=c.id
    ) e ON true
    LEFT JOIN LATERAL (
      SELECT sum(ml.fish_count) AS dead_fish
      FROM mortality_logs ml WHERE ml.cycle_id=c.id
    ) m ON true
    LEFT JOIN LATERAL (
      SELECT sum(hr.harvested_fish_count) AS harvested_fish_count,
        sum(hr.harvested_weight_kg) AS harvested_weight_kg,
        sum(hr.rejected_fish_count) AS rejected_fish_count,
        sum(hr.rejected_weight_kg) AS rejected_weight_kg
      FROM harvest_records hr WHERE hr.cycle_id=c.id
    ) h ON true
    LEFT JOIN LATERAL (
      SELECT sum(sa.quantity_kg) AS sold_kg, sum(sa.total_amount_egp) AS revenue_egp
      FROM sales sa WHERE sa.cycle_id=c.id AND sa.farm_id=${farmId}
    ) s ON true
    WHERE p.farm_id=${farmId}
    ORDER BY c.stocking_date DESC, c.created_at DESC
  `;
  return NextResponse.json({ data: rows });
}
