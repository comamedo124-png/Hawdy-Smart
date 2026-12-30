import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function firstRow<T>(rows: unknown): T | undefined {
  if (!Array.isArray(rows)) return undefined;
  return rows[0] as T | undefined;
}

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const [cycles, feed, mortality, water, finance, inventory, recentSales, recentExpenses] = await Promise.all([
    sql`SELECT count(*) FILTER (WHERE c.status='active')::int AS active_cycles,
      COALESCE(sum(c.initial_fish_count) FILTER (WHERE c.status='active'),0)::bigint AS stocked_fish
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}`,
    sql`SELECT COALESCE(sum(f.quantity_kg),0)::numeric AS total_kg,
      COALESCE(sum(f.quantity_kg * f.unit_cost_egp),0)::numeric AS estimated_cost_egp,
      count(*)::int AS entries FROM feed_logs f JOIN production_cycles c ON c.id=f.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
      AND f.fed_at >= date_trunc('month',now())`,
    sql`SELECT COALESCE(sum(m.fish_count),0)::bigint AS fish_count,
      count(*)::int AS entries FROM mortality_logs m JOIN production_cycles c ON c.id=m.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
      AND m.occurred_at >= date_trunc('month',now())`,
    sql`SELECT w.id,w.pond_id,p.name AS pond_name,w.measured_at,w.temperature_c,
      w.dissolved_oxygen_mg_l,w.ph,w.ammonia_mg_l,w.nitrite_mg_l,w.salinity_ppt
      FROM water_measurements w JOIN ponds p ON p.id=w.pond_id
      WHERE p.farm_id=${farmId} AND w.measured_at >= now()-interval '7 days'
      ORDER BY w.measured_at DESC LIMIT 50`,
    sql`SELECT COALESCE((SELECT sum(s.total_amount_egp) FROM sales s WHERE s.farm_id=${farmId}
        AND s.sale_date >= date_trunc('month',CURRENT_DATE)::date),0)::numeric AS sales_egp,
      COALESCE((SELECT sum(e.amount_egp) FROM expenses e WHERE e.farm_id=${farmId}
        AND e.expense_date >= date_trunc('month',CURRENT_DATE)::date),0)::numeric AS expenses_egp`,
    sql`SELECT id,name,category,unit,quantity,reorder_level,average_unit_cost_egp
      FROM inventory_items WHERE farm_id=${farmId} ORDER BY
      (quantity <= reorder_level) DESC, name ASC LIMIT 100`,
    sql`SELECT id,sale_date,buyer_name,quantity_kg,unit_price_egp,total_amount_egp
      FROM sales WHERE farm_id=${farmId} ORDER BY sale_date DESC,created_at DESC LIMIT 8`,
    sql`SELECT id,expense_date,category,description,amount_egp
      FROM expenses WHERE farm_id=${farmId} ORDER BY expense_date DESC,created_at DESC LIMIT 8`
  ]);
  return NextResponse.json({data:{
    cycles:firstRow(cycles)||{active_cycles:0,stocked_fish:0},
    feed:firstRow(feed)||{total_kg:0,estimated_cost_egp:0,entries:0},
    mortality:firstRow(mortality)||{fish_count:0,entries:0},
    water,finance:firstRow(finance)||{sales_egp:0,expenses_egp:0},
    inventory,recentSales,recentExpenses
  }});
}
