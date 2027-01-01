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
      (SELECT g.average_weight_g FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_average_weight_g,
      (SELECT g.sampled_at FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_sampled_at,
      (SELECT g.sampled_fish_count FROM growth_samples g WHERE g.cycle_id=c.id ORDER BY g.sampled_at DESC LIMIT 1) AS latest_sample_size
    FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
    WHERE c.id=${cycleId} AND p.farm_id=${farmId}
    LIMIT 1
  `;
  const row = rows[0] as Record<string, any> | undefined;
  if (!row) return NextResponse.json({ error: "دورة التربية غير موجودة في هذه المزرعة" }, { status: 404 });

  const initialCount = Number(row.initial_fish_count || 0);
  const dead = Number(row.mortality_count || 0);
  const survivingCount = Math.max(0, initialCount - dead);
  const initialWeightG = row.initial_avg_weight_g == null ? null : Number(row.initial_avg_weight_g);
  const latestWeightG = row.latest_average_weight_g == null ? null : Number(row.latest_average_weight_g);
  const initialBiomassKg = initialWeightG === null ? null : initialCount * initialWeightG / 1000;
  const currentBiomassKg = latestWeightG === null ? null : survivingCount * latestWeightG / 1000;
  const biomassGainKg = initialBiomassKg === null || currentBiomassKg === null ? null : currentBiomassKg - initialBiomassKg;
  const feedKg = Number(row.total_feed_kg || 0);
  const fcr = biomassGainKg !== null && biomassGainKg > 0 ? feedKg / biomassGainKg : null;
  const feedCost = Number(row.feed_cost_egp || 0);
  const rationKgPerDay = currentBiomassKg !== null && feedRatePercent !== null
    ? currentBiomassKg * feedRatePercent / 100 : null;
  const harvestBiomassKg = targetWeightG === null ? null : survivingCount * targetWeightG / 1000;
  const expectedRevenue = harvestBiomassKg !== null && salePricePerKg !== null ? harvestBiomassKg * salePricePerKg : null;
  const estimatedMarginAfterEnteredCosts = expectedRevenue === null ? null : expectedRevenue - feedCost - otherCostsEgp;

  return NextResponse.json({
    data: {
      cycle: { id: row.id, name: row.cycle_name, species: row.species, pondName: row.pond_name, status: row.status, stockingDate: row.stocking_date, expectedHarvestDate: row.expected_harvest_date },
      population: { initialCount, recordedMortality: dead, estimatedSurvivors: survivingCount },
      growth: { initialAverageWeightG: initialWeightG, latestAverageWeightG: latestWeightG, latestSampledAt: row.latest_sampled_at, sampleSize: row.latest_sample_size == null ? null : Number(row.latest_sample_size), initialBiomassKg, estimatedCurrentBiomassKg: currentBiomassKg, estimatedBiomassGainKg: biomassGainKg },
      feeding: { totalFeedKg: feedKg, feedCostEgp: feedCost, apparentFcr: fcr, feedRatePercent, suggestedDailyFeedKg: rationKgPerDay },
      forecast: { targetAverageWeightG: targetWeightG, estimatedHarvestBiomassKg: harvestBiomassKg, salePricePerKgEgp: salePricePerKg, expectedRevenueEgp: expectedRevenue, otherCostsEgp, estimatedMarginAfterEnteredCostsEgp: estimatedMarginAfterEnteredCosts, excludedCostNote: "الهامش يخص تكلفة العلف والتكاليف الإضافية التي أدخلتها فقط، ولا يشمل أي مصروفات غير مسجلة." },
      caveats: [
        "العدد المتبقي تقديري = عدد الزريعة المسجل ناقص إجمالي النفوق المسجل؛ لا يشمل أي فرز أو نقل أو فقد غير مسجل.",
        "الكتلة الحيوية الحالية تقديرية باستخدام أحدث متوسط وزن وعدد الباقي التقديري.",
        "معامل التحويل الظاهري = إجمالي العلف المسجل ÷ الزيادة التقديرية في الكتلة الحيوية؛ لا يصح عند غياب عينة وزن أو عندما تكون الزيادة صفرًا أو سالبة، ولا يصحح وزن الأسماك النافقة.",
        "معدل العلف اليومي إرشادي حسابيًا فقط؛ يجب تحديد نسبة التغذية المناسبة حسب النوع والحجم والحرارة والأكسجين وسلوك التغذية."
      ]
    }
  });
}
