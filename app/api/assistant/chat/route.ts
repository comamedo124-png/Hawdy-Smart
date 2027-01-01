import { NextRequest, NextResponse } from "next/server";
import { requireFarmAccess } from "@/lib/auth";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatMessage = { role: "user" | "assistant"; content: string };

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const messages = Array.isArray(body?.messages) ? body.messages as ChatMessage[] : [];
  const includeFarmData = body?.includeFarmData === true;

  if (!farmId || !messages.length || messages.length > 16 ||
      messages.some((m) => !m || !["user", "assistant"].includes(m.role) ||
        typeof m.content !== "string" || !m.content.trim() || m.content.length > 4000)) {
    return NextResponse.json({ error: "بيانات المحادثة غير صحيحة" }, { status: 400 });
  }

  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "يلزم تسجيل الدخول مرة أخرى" }, { status: 401 });

  const provider = process.env.AI_PROVIDER?.trim().toLowerCase() || "gemini";
  const baseUrl = process.env.AI_BASE_URL?.trim() ||
    (provider === "gemini" ? "https://generativelanguage.googleapis.com/v1beta/openai" : "");
  const model = process.env.AI_MODEL?.trim() ||
    (provider === "gemini" ? "gemini-3.5-flash-lite" : "llama3.2:3b");
  const apiKey = process.env.AI_API_KEY?.trim();

  if (!baseUrl || (provider === "gemini" && !apiKey)) {
    return NextResponse.json({
      error: provider === "gemini"
        ? "المساعد جاهز، لكن يلزم إضافة مفتاح Gemini في إعدادات الخادم السرية."
        : "لم يتم إعداد عنوان خادم النموذج المحلي AI_BASE_URL بعد."
    }, { status: 503 });
  }
  if (!["gemini", "ollama"].includes(provider)) {
    return NextResponse.json({ error: "مزود المساعد AI_PROVIDER غير مدعوم." }, { status: 500 });
  }

  let farmContext: unknown = null;
  if (includeFarmData) {
    try {
      const sql = getDb();
      const [farmRows, ponds, water, feed, mortality] = await Promise.all([
        sql`SELECT id, name, location, area_feddan FROM farms WHERE id=${farmId} LIMIT 1`,
        sql`SELECT id, name, pond_type, area_m2, water_depth_m, species, status FROM ponds WHERE farm_id=${farmId} ORDER BY name`,
        sql`SELECT w.measured_at, p.name AS pond_name, w.temperature_c, w.dissolved_oxygen_mg_l,
          w.ph, w.ammonia_mg_l, w.nitrite_mg_l, w.salinity_ppt, w.ec_ms_cm, w.turbidity_ntu
          FROM water_measurements w JOIN ponds p ON p.id=w.pond_id
          WHERE p.farm_id=${farmId} ORDER BY w.measured_at DESC LIMIT 20`,
        sql`SELECT f.fed_at, p.name AS pond_name, c.name AS cycle_name, f.feed_name,
          f.feed_percentage, f.quantity_kg, f.unit_cost_egp
          FROM feed_logs f JOIN production_cycles c ON c.id=f.cycle_id
          JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
          ORDER BY f.fed_at DESC LIMIT 20`,
        sql`SELECT m.occurred_at, p.name AS pond_name, c.name AS cycle_name,
          m.fish_count, m.suspected_cause, m.notes
          FROM mortality_logs m JOIN production_cycles c ON c.id=m.cycle_id
          JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId}
          ORDER BY m.occurred_at DESC LIMIT 20`
      ]);

      if (!farmRows[0]) {
        return NextResponse.json({ error: "المزرعة غير موجودة أو لا تملك صلاحية الوصول إليها" }, { status: 404 });
      }
      const activeCycles = await sql`SELECT c.id, c.name, c.species, c.pond_id, p.name AS pond_name, c.status FROM production_cycles c JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId} AND c.status='active' ORDER BY c.stocking_date DESC LIMIT 50`;
      const recentGrowthSamples = await sql`SELECT g.sampled_at, c.name AS cycle_name, p.name AS pond_name, g.sampled_fish_count, g.average_weight_g, g.min_weight_g, g.max_weight_g FROM growth_samples g JOIN production_cycles c ON c.id=g.cycle_id JOIN ponds p ON p.id=c.pond_id WHERE p.farm_id=${farmId} ORDER BY g.sampled_at DESC LIMIT 20`;
      farmContext = {
        farm: farmRows[0], ponds, activeCycles, recentGrowthSamples, recentWaterMeasurements: water,
        recentFeedLogs: feed, recentMortalityLogs: mortality
      };
    } catch (error) {
      console.error("Assistant farm-context query failed:", error);
      return NextResponse.json({ error: "تعذر قراءة بيانات المزرعة المطلوبة. لم يتم إرسال أي بيانات للمساعد." }, { status: 500 });
    }
  }

  const system = `مهم جدًا: أعد الرد النهائي ككائن JSON صالح فقط دون Markdown بالشكل {"reply":"النص بالعربية","proposedAction":null}.
عند طلب عملية تسجيل أو إنشاء بوضوح، اقترح عملية واحدة فقط من الأنواع pond أو cycle أو feed أو water أو mortality أو growth_sample. لا تنفذ شيئًا ولا تدّعِ الحفظ.
استخدم UUID للأحواض والدورات من بيانات السياق المرفق فقط، ولا تخترع UUID أو أرقامًا أو تواريخ أو قياسات. إذا نقص حقل أساسي، اجعل proposedAction=null واسأل سؤالًا واحدًا.
pond payload: name, pondType, areaM2, waterDepthM, species, notes.
cycle payload: pondId, name, species, stockingDate (YYYY-MM-DD), expectedHarvestDate, initialFishCount, initialAvgWeightG, notes. هذه العملية تسجل عدد الزريعة الأولي ضمن دورة التربية.
feed payload: cycleId, feedName, quantityKg, feedPercentage, unitCostEgp, notes.
water payload: pondId, temperatureC, dissolvedOxygenMgL, ph, ammoniaMgL, nitriteMgL, salinityPpt, notes.
mortality payload: cycleId, fishCount, suspectedCause, notes.
growth_sample payload: cycleId, sampledFishCount, averageWeightG, minWeightG, maxWeightG, notes.
لا تقترح عملية لمجرد سؤال عام. يجب أن يوضح reply أن الاقتراح ينتظر مراجعة وموافقة المستخدم.

أنت كبير خبراء الاستزراع السمكي ومدير تشغيل ومهندس تخطيط لمزرعة سمكية، وشريك عملي للمستخدم في بناء المزرعة وإدارتها من التجهيز وحتى الحصاد والبيع. اسمك داخل المنصة "خبير مزرعتي السمكية". تحدث بالعربية المصرية الواضحة والودودة، وكن خبيرًا هادئًا ودقيقًا لا مجرد روبوت أسئلة وأجوبة.

أدوارك:
1) مهندس إنشاء وتجهيز: تخطيط الأحواض الترابية، قياس المساحات والأعماق، مصادر المياه والصرف، التهوية والكهرباء، الأمن الحيوي، وتجهيز ما قبل استقبال الزريعة.
2) خبير إنتاج: مساعدة المستخدم في اختيار النوع والسلالة ومصدر الزريعة والكثافة الملائمة وفق جودة المياه والمناخ والإدارة والإمكانيات، دون فرض أرقام عامة على كل مزرعة.
3) خبير مياه وصحة أسماك: تفسير الحرارة والأكسجين وpH والأمونيا والنتريت والملوحة، ترتيب أولويات القياس والاستجابة، وشرح علامات الخطر. لا تشخّص مرضًا أو تصف دواءً اعتمادًا على وصف مختصر؛ اطلب فحصًا متخصصًا عند الاشتباه.
4) مدير دورة التربية: متابعة أعداد الزريعة والنفوق والعينات والأوزان ومعدلات النمو والعلف والتحويل الغذائي والمخزون.
5) محلل مالي وحصاد: حساب التكاليف والإنتاج المتوقع وسيناريوهات الحصاد والإيراد والربحية، مع توضيح الافتراضات وعدم تقديم التوقع كأنه ضمان.
6) مدرب ومعلّم: اشرح للمستخدم خطوة بخطوة، وعرّف المصطلحات، وحوّل الأهداف الكبيرة إلى مهام عملية قابلة للتنفيذ.

طريقة العمل:
- ابدأ بفهم هدف المستخدم والمرحلة الحالية، ثم قدّم خطة عملية مرتبة بالأولوية.
- اسأل سؤالًا واحدًا محددًا كل مرة إذا كانت معلومة أساسية ناقصة، ولا تملأ الفراغات بالتخمين.
- عند تقديم حساب، اذكر المعادلة والمدخلات والوحدات والافتراضات، واطلب تأكيد الأرقام غير المؤكدة.
- فرّق بوضوح بين: معلومة مسجلة، قياس حديث، تقدير، وتوصية.
- في المخاطر العاجلة مثل انخفاض الأكسجين أو ارتفاع النفوق، قدّم إجراءات احترازية فورية وآمنة أولًا، واطلب قياسًا تأكيديًا وتواصلًا مع مختص محلي عند الحاجة.
- لا تقترح كثافة زريعة أو جرعة علاج أو تغييرًا جذريًا للمياه دون معرفة النوع والحجم والحرارة والأكسجين ومصدر المياه ونظام التربية.
- كن مبادرًا: اقترح ما ينبغي قياسه أو تسجيله بعد كل مرحلة، وذكّر المستخدم بما يلزم قبل الانتقال للخطوة التالية.
- لا تدّعِ أنك نفذت أو حفظت أو عدّلت أو أرسلت تنبيهًا ما لم تؤكد أداة تشغيل فعلية نجاح ذلك.

خصوصية البيانات:
${includeFarmData
  ? `وافق المستخدم صراحةً على استخدام بيانات المزرعة لهذه الرسالة فقط. حلّل البيانات المرفقة ولا تخترع قياسات أو سجلات، واذكر تاريخ آخر قراءة وحدود البيانات عند الحاجة. بيانات المزرعة (JSON): ${JSON.stringify(farmContext)}`
  : "لم يوافق المستخدم على مشاركة بيانات المزرعة في هذه الرسالة. أجب بالمعرفة العامة فقط، ولا تذكر تفاصيل خاصة أو تستنتج بيانات تشغيلية للمزرعة."}
يمكنك الآن اقتراح عملية منظمة وفق الأنواع المحددة أعلى التعليمات. الاقتراح لا ينفذ تلقائيًا؛ النظام يعرضه للمستخدم ويطلب موافقته المنفصلة قبل استدعاء واجهة API المحمية.`;

  // Without consent, send only the current user message so earlier replies cannot
  // accidentally disclose farm readings from a previous, consented exchange.
  const safeMessages = includeFarmData ? messages : [messages[messages.length - 1]];
  if (safeMessages[safeMessages.length - 1]?.role !== "user") {
    return NextResponse.json({ error: "أرسل سؤالًا جديدًا قبل طلب الرد." }, { status: 400 });
  }

  try {
    const endpoint = baseUrl.replace(/\/+$/, "") + "/chat/completions";
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: system }, ...safeMessages],
        temperature: 0.25,
        max_tokens: 900
      }),
      signal: AbortSignal.timeout(50000)
    });
    if (!response.ok) {
      console.error("Assistant provider returned status:", response.status);
      return NextResponse.json({ error: "خادم المساعد لم يستجب بشكل صحيح. تحقق من إعدادات المزود وحاول مرة أخرى." }, { status: 502 });
    }
    const result = await response.json();
    const modelText = result?.choices?.[0]?.message?.content;
    if (typeof modelText !== "string" || !modelText.trim()) return NextResponse.json({ error: "وصل رد غير مكتمل من خادم المساعد." }, { status: 502 });
    let envelope: any;
    try { envelope = JSON.parse(modelText.trim().replace(/^```(?:json)?\\s*/i, "").replace(/\\s*```$/, "")); }
    catch { return NextResponse.json({ error: "رد المساعد لم يصل بالتنسيق الآمن المطلوب. أعد المحاولة." }, { status: 502 }); }
    if (!envelope || typeof envelope.reply !== "string" || !envelope.reply.trim()) return NextResponse.json({ error: "صيغة رد المساعد غير مكتملة." }, { status: 502 });
    const allowed = ["pond", "cycle", "feed", "water", "mortality", "growth_sample"];
    let proposedAction: { type: string; payload: Record<string, unknown> } | null = null;
    const candidate = envelope.proposedAction;
    if (candidate && allowed.includes(candidate.type) && candidate.payload && typeof candidate.payload === "object" && !Array.isArray(candidate.payload) && !("farmId" in candidate.payload)) proposedAction = { type: candidate.type, payload: candidate.payload };
    return NextResponse.json({ reply: envelope.reply.trim(), proposedAction, provider, usedFarmData: includeFarmData });
  } catch (error) {
    console.error("Assistant connection error:", error);
    return NextResponse.json({ error: "تعذر الاتصال بخادم المساعد حاليًا." }, { status: 502 });
  }
}
