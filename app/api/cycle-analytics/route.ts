import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const numberParam = (value: string | null) => value == null || value === "" ? null : Number(value);

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  const cycleId = request.nextUrl.searchParams.get("cycleId") || "";
  if (!farmId || !cycleId) return NextResponse.json({ error: "المزرعة ودورة التربية مطلوبتان" }, { status: 400 });
  if (!await requireFarmAccess(farmId)) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });

  const targetWeightG = numberParam(request.nextUrl.searchParams.get("targetWeightG"));
  const salePricePerKg = numberParam(request.nextUrl.searchParams.get("salePricePerKg"));
  const feedRatePercent = numberParam(request.nextUrl.searchParams.get("feedRatePercent"));
  const otherCostsEgp = numberParam(request.nextUrl.searchParams.get("otherCostsEgp")) ?? 0;
  if ((targetWeightG !== null && (!Number.isFinite(targetWeightG) || targetWeightG <= 0)) ||
      (salePricePerKg !== null && (!Number.isFinite(salePricePerKg) || salePricePerKg < 0)) ||
      (feedRatePercent !== null && (!Number.isFinite(feedRatePercent) || feedRatePercent < 0 || feedRatePercent > 100)) ||
      !Number.isFinite(otherCostsEgp) || otherCostsEgp < 0) {
    return NextResponse.json({ error: "مدخلات التوقعات المالية أو التغذية غير صحيحة" }, { status: 400 });
  }

  const sql = getDb();
  const rows = await sql`
    SELECT c.id, c.name AS cycle_name, c.species, c.stocking_date,
      c.expected_harvest_date, c.initial_fish_count, c.initial_avg_weight_g,
      c.status, p.id AS pond_id, p.name AS pond_name,
      COALESCE((SELECT SUM(m.fish_count) FROM mortality_logs m WHERE m.cycle_id=c.id),0) AS mortality_count,
      COALESCE((SELECT SUM(f.quantity_kg) FROM feed_logs f WHERE f.cycle_id=c.id),0) AS total_feed_kg,
      COALESCE((SELECT SUM(f.quantity_kg * COALESCE(f.unit_cost_egp,0)) FROM feed_logs f WHERE f.cycle_id=c.id),0) AS feed_cost_egp,
      COALESCE((SELECT SUM(e.amount_egp) FROM expenses e WHERE e.cycle_id=c.id AND LOWER(e.category) NOT LIKE '%feed%' AND LOWER(e.category) NOT LIKE '%علف%' AND LOWER(e.category) NOT LIKE '%أعلاف%'),0) AS recorded_non_feed_expenses_egp,
      COALESCE((SELECT SUM(s.quantity_kg * s.unit_price_egp) FROM sales s WHERE s.cycle_id=c.id),0) AS realized_sales_revenue_egp,
      COALESCE((SELECT SUM(s.quantity_kg) FROM sales s WHERE s.cycle_id=c.id),0) AS sold_weight_kg,
      COALESCE((SELECT SUM(h.harvested_weight_kg) FROM harvest_records h WHERE h.cycle_id=c.id),0) AS recorded_harvest_weight_kg,\n      COALESCE((SELECT SUM(h.rejected_weight_kg) FROM harvest_records h WHERE h.cycle_id=c.id),0) AS rejected_harvest_weight_kg,
      COALESCE((SELECT SUM(h.harvested_fish_count) FROM harvest_records h WHERE h.cycle_id=c.id),0) AS recorded_harvest_fish_count,
      (SELECT g.average_weight_g FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_average_weight_g,
      (SELECT g.sampled_at FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_sampled_at,
      (SELECT g.sampled_fish_count FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_sample_size,
      (SELECT g.average_weight_g FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC OFFSET 1 LIMIT 1) AS previous_average_weight_g,
      (SELECT g.sampled_at FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC OFFSET 1 LIMIT 1) AS previous_sampled_at
    FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId}
    LIMIT 1
  `;
  const row = rows[0] as Record<string, any> | undefined;
  if (!row) return NextResponse.json({ error: "دورة التربية غير موجودة في هذه المزرعة" }, { status: 404 });

  const initialCount = Number(row.initial_fish_count || 0);
  const dead = Number(row.mortality_count || 0);
  const harvestedFishCount = Number(row.recorded_harvest_fish_count || 0);
  const recordedHarvestWeightKg = Number(row.recorded_harvest_weight_kg || 0);
  const survivingCount = Math.max(0, initialCount - dead - harvestedFishCount);
  const initialWeightG = row.initial_avg_weight_g == null ? null : Number(row.initial_avg_weight_g);
  const latestWeightG = row.latest_average_weight_g == null ? null : Number(row.latest_average_weight_g);
  const initialBiomassKg = initialWeightG === null ? null : initialCount * initialWeightG / 1000;
  const currentBiomassKg = latestWeightG === null ? null : survivingCount * latestWeightG / 1000;
  const biomassGainKg = initialBiomassKg === null || currentBiomassKg === null ? null : currentBiomassKg + recordedHarvestWeightKg - initialBiomassKg;
  const previousWeightG = row.previous_average_weight_g == null ? null : Number(row.previous_average_weight_g);
  const previousSampledAt = row.previous_sampled_at ? new Date(row.previous_sampled_at) : null;
  const latestSampledAt = row.latest_sampled_at ? new Date(row.latest_sampled_at) : null;
  const sampleDays = previousSampledAt && latestSampledAt ? (latestSampledAt.getTime()-previousSampledAt.getTime())/86400000 : 0;
  const averageDailyGainG = previousWeightG !== null && latestWeightG !== null && sampleDays > 0 ? (latestWeightG-previousWeightG)/sampleDays : null;
  const daysToTarget = row.status === "active" && survivingCount > 0 && targetWeightG !== null && latestWeightG !== null && averageDailyGainG !== null && averageDailyGainG > 0 && targetWeightG > latestWeightG ? (targetWeightG-latestWeightG)/averageDailyGainG : null;
  const expectedHarvestDate = daysToTarget !== null ? new Date(Date.now()+daysToTarget*86400000).toISOString().slice(0,10) : null;
  const feedKg = Number(row.total_feed_kg || 0);
  const fcr = biomassGainKg !== null && biomassGainKg > 0 ? feedKg / biomassGainKg : null;
  const feedCost = Number(row.feed_cost_egp || 0);
  const otherRecordedExpenses = Number(row.recorded_non_feed_expenses_egp || 0);
  const realizedSalesRevenue = Number(row.realized_sales_revenue_egp || 0);
  const soldWeightKg = Number(row.sold_weight_kg || 0);\n  const rejectedHarvestWeightKg = Number(row.rejected_harvest_weight_kg || 0);\n  const netHarvestedWeightKg = Math.max(0, recordedHarvestWeightKg - rejectedHarvestWeightKg);\n  const unsoldHarvestWeightKg = Math.max(0, netHarvestedWeightKg - soldWeightKg);
  const totalRecordedCosts = feedCost + otherRecordedExpenses;
  const realizedProfit = realizedSalesRevenue - totalRecordedCosts;
  const rationKgPerDay = currentBiomassKg !== null && feedRatePercent !== null
    ? currentBiomassKg * feedRatePercent / 100 : null;
  const harvestBiomassKg = targetWeightG === null || row.status !== "active" || survivingCount <= 0 ? null : survivingCount * targetWeightG / 1000;
  const expectedRevenue = harvestBiomassKg !== null && salePricePerKg !== null ? harvestBiomassKg * salePricePerKg : null;
  const estimatedMarginAfterEnteredCosts = expectedRevenue === null ? null : expectedRevenue - feedCost - otherRecordedExpenses - otherCostsEgp;

  return NextResponse.json({
    data: {
      cycle: { id: row.id, name: row.cycle_name, species: row.species, pondName: row.pond_name, status: row.status, stockingDate: row.stocking_date, expectedHarvestDate: row.expected_harvest_date },
      population: { initialCount, recordedMortality: dead, recordedHarvestFishCount: harvestedFishCount, estimatedSurvivors: survivingCount },
      growth: { initialAverageWeightG: initialWeightG, latestAverageWeightG: latestWeightG, latestSampledAt: row.latest_sampled_at, sampleSize: row.latest_sample_size == null ? null : Number(row.latest_sample_size), previousAverageWeightG: previousWeightG, averageDailyGainG, estimatedDaysToTarget: daysToTarget, expectedHarvestDateFromGrowthTrend: expectedHarvestDate, initialBiomassKg, estimatedCurrentBiomassKg: currentBiomassKg, estimatedBiomassGainKg: biomassGainKg },
      feeding: { totalFeedKg: feedKg, feedCostEgp: feedCost, apparentFcr: fcr, feedRatePercent, suggestedDailyFeedKg: rationKgPerDay },
      financials: { recordedNonFeedExpensesEgp: otherRecordedExpenses, recordedFeedCostEgp: feedCost, totalRecordedCostsEgp: totalRecordedCosts, realizedSalesRevenueEgp: realizedSalesRevenue, realizedProfitEgp: realizedProfit, enteredAdditionalCostsEgp: otherCostsEgp, soldWeightKg, recordedHarvestWeightKg, rejectedHarvestWeightKg, netHarvestedWeightKg, unsoldHarvestWeightKg },\n      harvest: { grossHarvestedWeightKg: recordedHarvestWeightKg, rejectedWeightKg: rejectedHarvestWeightKg, netSaleableWeightKg: netHarvestedWeightKg, soldWeightKg, remainingSaleableWeightKg: unsoldHarvestWeightKg }, 
      forecast: { targetAverageWeightG: targetWeightG, estimatedHarvestBiomassKg: harvestBiomassKg, salePricePerKgEgp: salePricePerKg, expectedRevenueEgp: expectedRevenue, otherCostsEgp, estimatedMarginAfterEnteredCostsEgp: estimatedMarginAfterEnteredCosts, excludedCostNote: "الهامش التقديري يخص العلف والمصروفات المسجلة غير المصنفة كعلف والتكاليف الإضافية التي أدخلتها فقط؛ لا يشمل أي مصروفات أخرى غير مسجلة." },
      caveats: [
        "العدد المتبقي تقديري = عدد الزريعة المسجل ناقص النفوق والحصاد المسجلين؛ لا يشمل أي فرز أو نقل أو فقد غير مسجل.",\n        "المبيعات لا تتجاوز الوزن الصافي المسجل للحصاد بعد خصم وزن المستبعد. الربح المسجل هنا نتيجة تشغيلية نقدية = الإيرادات المسجلة ناقص كل تكاليف العلف والمصروفات المسجلة، ولا يوزع تكلفة المخزون غير المباع على المبيعات."
        "الكتلة الحيوية الحالية تقديرية باستخدام أحدث متوسط وزن وعدد الباقي التقديري.",
        "معامل التحويل الظاهري = إجمالي العلف المسجل ÷ (الكتلة الحيوية الحالية + وزن الحصاد المسجل - الكتلة الابتدائية)؛ لا يصح عند غياب عينة وزن أو عندما تكون الزيادة صفرًا أو سالبة، ولا يصحح وزن الأسماك النافقة لعدم توفر وزنها.",
        "معدل النمو اليومي وتاريخ بلوغ وزن الهدف يعتمدان على عينتين مسجلتين على الأقل، وهما تقدير خطي لا يضمن موعد الحصاد الفعلي.",
        "معدل العلف اليومي إرشادي حسابيًا فقط؛ يجب تحديد نسبة التغذية المناسبة حسب النوع والحجم والحرارة والأكسجين وسلوك التغذية."
      ]
    }
  });
}
