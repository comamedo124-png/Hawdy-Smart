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
      COALESCE(m.dead_biomass_kg,0)::numeric AS dead_biomass_kg,
      COALESCE(m.unweighed_mortality_logs,0)::integer AS unweighed_mortality_logs,
      CASE WHEN c.initial_fish_count > 0
        THEN GREATEST(0, (c.initial_fish_count-COALESCE(m.dead_fish,0))::numeric / c.initial_fish_count * 100)
        ELSE NULL END AS survival_rate_pct,
      CASE WHEN COALESCE(h.harvested_fish_count,0)-COALESCE(h.rejected_fish_count,0) > 0
        THEN (h.harvested_weight_kg-COALESCE(h.rejected_weight_kg,0)) /
          (h.harvested_fish_count-COALESCE(h.rejected_fish_count,0))
        ELSE NULL END AS average_harvest_weight_kg,
      CASE WHEN c.initial_avg_weight_g > 0 AND COALESCE(m.unweighed_mortality_logs,0)=0
        AND (COALESCE(h.harvested_weight_kg,0)+COALESCE(m.dead_biomass_kg,0) -
          (c.initial_fish_count*c.initial_avg_weight_g/1000.0)) > 0
        THEN COALESCE(f.feed_kg,0) /
          (COALESCE(h.harvested_weight_kg,0)+COALESCE(m.dead_biomass_kg,0) -
            (c.initial_fish_count*c.initial_avg_weight_g/1000.0))
        ELSE NULL END AS fcr,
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
      SELECT sum(ml.fish_count) AS dead_fish,
        sum(CASE WHEN mw.weighed_fish_count > 0
          THEN ml.fish_count::numeric * mw.weighed_weight_kg / mw.weighed_fish_count
          ELSE 0 END) AS dead_biomass_kg,
        count(*) FILTER (WHERE mw.id IS NULL) AS unweighed_mortality_logs
      FROM mortality_logs ml
      LEFT JOIN mortality_weight_records mw ON mw.mortality_log_id=ml.id
      WHERE ml.cycle_id=c.id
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
