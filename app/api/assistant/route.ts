import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Message = { role: "user" | "assistant"; content: string };
const fmt = (v: unknown) => Number(v || 0).toLocaleString("ar-EG", { maximumFractionDigits: 2 });
const has = (s: string, words: string[]) => words.some(w => s.includes(w));

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const question = typeof body?.message === "string" ? body.message.trim().slice(0, 1200) : "";
  const history: Message[] = Array.isArray(body?.history)
    ? body.history.filter((m: any) => (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string").slice(-8)
    : [];
  if (!farmId || !question) return NextResponse.json({ error: "اكتب سؤالك أولًا." }, { status: 400 });
  if (!await requireFarmAccess(farmId)) return NextResponse.json({ error: "انتهت جلسة المزرعة أو الرابط غير مصرح به." }, { status: 401 });

  const sql = getDb();
  const [farmRows, ponds, cycles, feed, mortality, water, inventory, finance] = await Promise.all([
    sql`SELECT name, location FROM farms WHERE id=${farmId} LIMIT 1`,
    sql`SELECT p.id,p.name,p.status,p.species,p.area_m2,
      (SELECT count(*)::int FROM production_cycles c WHERE c.pond_id=p.id AND c.status='active') AS active_cycles
      FROM ponds p WHERE p.farm_id=${farmId} ORDER BY p.name`,
    sql`SELECT c.id,c.name,c.species,c.status,c.stocking_date,c.expected_harvest_date,
      c.initial_fish_count,c.initial_avg_weight_g,p.name AS pond_name,
      COALESCE((SELECT sum(m.fish_count) FROM mortality_logs m WHERE m.cycle_id=c.id),0)::int AS mortality_total,
      COALESCE((SELECT sum(f.quantity_kg) FROM feed_logs f WHERE f.cycle_id=c.id),0)::numeric AS feed_total
      FROM production_cycles c JOIN ponds p ON p.id=c.pond_id
      WHERE p.farm_id=${farmId} ORDER BY c.created_at DESC LIMIT 20`,
    sql`SELECT COALESCE(sum(f.quantity_kg),0)::numeric AS kg,
      COALESCE(sum(f.quantity_kg*f.unit_cost_egp),0)::numeric AS cost,
      count(*)::int AS entries FROM feed_logs f JOIN production_cycles c ON c.id=f.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId} AND f.fed_at >= date_trunc('month',now())`,
    sql`SELECT COALESCE(sum(m.fish_count),0)::int AS fish,count(*)::int AS entries,
      max(m.occurred_at) AS latest FROM mortality_logs m JOIN production_cycles c ON c.id=m.cycle_id
      JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId} AND m.occurred_at >= date_trunc('month',now())`,
    sql`SELECT w.measured_at,w.temperature_c,w.dissolved_oxygen_mg_l,w.ph,w.ammonia_mg_l,
      w.nitrite_mg_l,w.salinity_ppt,p.name AS pond_name FROM water_measurements w
      JOIN ponds p ON p.id=w.pond_id WHERE p.farm_id=${farmId}
      ORDER BY w.measured_at DESC LIMIT 10`,
    sql`SELECT name,category,unit,quantity,reorder_level,average_unit_cost_egp
      FROM inventory_items WHERE farm_id=${farmId} ORDER BY (quantity<=reorder_level) DESC,name LIMIT 80`,
    sql`SELECT COALESCE((SELECT sum(total_amount_egp) FROM sales WHERE farm_id=${farmId}
      AND sale_date>=date_trunc('month',CURRENT_DATE)::date),0)::numeric AS sales,
      COALESCE((SELECT sum(amount_egp) FROM expenses WHERE farm_id=${farmId}
      AND expense_date>=date_trunc('month',CURRENT_DATE)::date),0)::numeric AS expenses`
  ]);
  const farm = farmRows[0] as any;
  if (!farm) return NextResponse.json({ error: "لم أجد المزرعة المرتبطة بهذه الجلسة." }, { status: 404 });
  const feedRow = (feed[0] || {}) as any, mort = (mortality[0] || {}) as any, money = (finance[0] || {}) as any;
  const active = (cycles as any[]).filter(c => c.status === "active");
  const low = (inventory as any[]).filter(x => Number(x.quantity) <= Number(x.reorder_level));
  const latest = (water as any[])[0];
  const q = question.toLocaleLowerCase("ar");
  const prev = history.filter(m => m.role === "user").slice(-2).map(m => m.content).join(" ");
  const followup = has(q, ["طيب", "وماذا", "وماله", "طب", "كمل", "وضح", "ليه", "ازاي", "كيف", "ماذا عن", "والأحواض", "والدورة"]);
  const context = followup && prev ? " مع ربطه بسؤالك السابق: " + prev.slice(-240) : "";
  let answer = "";

  if (has(q, ["ملخص", "حالة المزرعة", "اخبار المزرعة", "أخبار المزرعة", "ابدأ", "صباح الخير", "مساء الخير", "تقرير سريع"])) {
    answer = `أهلًا يا دكتور صالح. ده ملخص ${farm.name} من السجلات الحالية:\n• الأحواض المسجلة: ${ponds.length}.\n• دورات التربية النشطة: ${active.length}.\n• الأسماك عند بداية الدورات النشطة: ${fmt(active.reduce((s,c)=>s+Number(c.initial_fish_count||0),0))}.\n• علف الشهر الحالي: ${fmt(feedRow.kg)} كجم بتكلفة مسجلة ${fmt(feedRow.cost)} جنيه.\n• النفوق المسجل هذا الشهر: ${fmt(mort.fish)} سمكة.\n• المبيعات هذا الشهر: ${fmt(money.sales)} جنيه، والمصروفات: ${fmt(money.expenses)} جنيه.\n• أصناف المخزون عند حد إعادة الطلب أو أقل: ${low.length}.`;
  } else if (has(q, ["مياه", "الماء", "الأكسجين", "اكسجين", "ph", "حموضة", "أمونيا", "امونيا", "نتريت", "حرارة", "حراره"])) {
    if (!latest) answer = "لا توجد قياسات مياه مسجلة حتى الآن. سجّل قراءة من صفحة التشغيل والقياسات، وبعدها أقدر أراجع الأكسجين والحرارة ودرجة الحموضة والأمونيا والنتريت. لا أقدر أحكم على جودة المياه من غير قراءة حديثة.";
    else {
      const age = Math.max(0, Math.round((Date.now()-new Date(latest.measured_at).getTime())/3600000));
      answer = `آخر قراءة مسجلة في ${latest.pond_name} منذ حوالي ${fmt(age)} ساعة:\n• الأكسجين الذائب: ${latest.dissolved_oxygen_mg_l ?? "غير مسجل"} mg/L\n• الحرارة: ${latest.temperature_c ?? "غير مسجلة"} °C\n• pH: ${latest.ph ?? "غير مسجل"}\n• الأمونيا: ${latest.ammonia_mg_l ?? "غير مسجلة"} mg/L\n• النتريت: ${latest.nitrite_mg_l ?? "غير مسجل"} mg/L\n• الملوحة: ${latest.salinity_ppt ?? "غير مسجلة"} ppt\n${age>24?"تنبيه متابعة: القراءة أقدم من 24 ساعة؛ يُفضّل أخذ قراءة حديثة قبل اتخاذ قرار تشغيلي.":"القراءة حديثة نسبيًا. قارن القيم بنوع السمك ومرحلة التربية قبل أي تدخل."}`;
    }
  } else if (has(q, ["علف", "اعلاف", "أعلاف", "تغذية", "تغذيه", "استهلاك"])) {
    answer = `سجلات العلف خلال الشهر الحالي: ${fmt(feedRow.kg)} كجم في ${fmt(feedRow.entries)} عملية، والتكلفة المحسوبة من السجلات ${fmt(feedRow.cost)} جنيه.\n${active.length ? "الدورات النشطة: "+active.map(c=>c.name+" في "+c.pond_name+" (إجمالي علف مسجل "+fmt(c.feed_total)+" كجم)").join("؛ ") : "لا توجد دورة نشطة حاليًا."}\nدي كميات مسجلة وليست توصية بكمية التغذية. لتقييم معدل العلف بدقة نحتاج عينة وزن حديثة ودرجة حرارة وظروف المياه.`;
  } else if (has(q, ["نفوق", "نافق", "موت", "مات", "وفيات"])) {
    answer = `النفوق المسجل خلال الشهر الحالي: ${fmt(mort.fish)} سمكة في ${fmt(mort.entries)} سجل. آخر سجل: ${mort.latest ? new Date(mort.latest).toLocaleString("ar-EG") : "لا يوجد"}.\nراجع صفحة التشغيل لمعرفة الأسباب المسجلة لكل دورة. لو النفوق زاد فجأة، سجّل العدد والسبب المحتمل وافحص الأكسجين وجودة المياه فورًا؛ لا يمكنني تحديد السبب من العدد وحده.`;
  } else if (has(q, ["مخزون", "مخزن", "ناقص", "شراء", "مشتريات", "علف متبقي"])) {
    answer = low.length ? "الأصناف التي وصلت حد إعادة الطلب أو أقل:\n"+low.map(x=>`• ${x.name}: المتاح ${fmt(x.quantity)} ${x.unit}، وحد إعادة الطلب ${fmt(x.reorder_level)}.`).join("\n") : "لا توجد أصناف وصلت حد إعادة الطلب أو أقل وفق الكميات وحدود التنبيه المسجلة. راجع المخزون إذا كانت هناك حركات لم تُسجّل.";
  } else if (has(q, ["فلوس", "حساب", "تكلفة", "مصروف", "مبيعات", "ربح", "مالي", "مالية"])) {
    answer = `الحركة المالية المسجلة خلال الشهر الحالي:\n• المبيعات: ${fmt(money.sales)} جنيه.\n• المصروفات: ${fmt(money.expenses)} جنيه.\n• الفرق الحسابي: ${fmt(Number(money.sales||0)-Number(money.expenses||0))} جنيه.\nالفرق ده ليس صافي ربح محاسبيًا؛ لأنه لا يضمن إدراج كل تكاليف التشغيل أو المخزون أو الإهلاك.`;
  } else if (has(q, ["حوض", "أحواض", "احواض"])) {
    answer = ponds.length ? "الأحواض المسجلة:\n"+(ponds as any[]).map(p=>`• ${p.name}: ${p.species||"نوع غير محدد"}، الحالة ${p.status}، المساحة ${p.area_m2??"غير مسجلة"} م²، دورات نشطة ${p.active_cycles}.`).join("\n") : "لا توجد أحواض مسجلة للمزرعة.";
  } else if (has(q, ["دورة", "الدورات", "حصاد", "نمو", "سمك", "أسماك", "انتاج", "إنتاج"])) {
    answer = active.length ? "الدورات النشطة حاليًا:\n"+active.map(c=>`• ${c.name} — حوض ${c.pond_name}، ${c.species||"نوع غير محدد"}، تخزين ${fmt(c.initial_fish_count)} سمكة، نفوق مسجل ${fmt(c.mortality_total)}، علف مسجل ${fmt(c.feed_total)} كجم، موعد حصاد متوقع ${c.expected_harvest_date||"غير محدد"}.`).join("\n") : "لا توجد دورات نشطة حاليًا. توجد "+cycles.length+" دورة مسجلة إجمالًا. افتح صفحة دورات التربية لمراجعة حالتها أو بدء دورة جديدة.";
  } else {
    answer = `أنا مساعد إدارة ${farm.name} يا دكتور صالح. أقدر أراجع معك البيانات المسجلة وأشرح المؤشرات، لكن لا أنفّذ تغييرًا في السجلات من المحادثة.\nاسألني مثلًا: «إيه حالة المزرعة؟»، «آخر قراءة مياه؟»، «استهلاك العلف الشهر ده؟»، «معدل النفوق؟»، «إيه المخزون الناقص؟»، أو «اعرض الدورات النشطة». ${context}`;
  }
  return NextResponse.json({ answer, farmName: farm.name, generatedAt: new Date().toISOString() });
}
