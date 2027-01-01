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
      farmContext = {
        farm: farmRows[0], ponds, recentWaterMeasurements: water,
        recentFeedLogs: feed, recentMortalityLogs: mortality
      };
    } catch (error) {
      console.error("Assistant farm-context query failed:", error);
      return NextResponse.json({ error: "تعذر قراءة بيانات المزرعة المطلوبة. لم يتم إرسال أي بيانات للمساعد." }, { status: 500 });
    }
  }

  const system = `أنت مساعد متخصص في إدارة المزارع السمكية والاستزراع السمكي، وتتحدث بالعربية المصرية الواضحة. اسم المنصة "مزرعتي السمكية".
أجب عن الأسئلة العامة والتعليمية دون افتراض بيانات خاصة بالمزرعة.
${includeFarmData
  ? `وافق المستخدم صراحةً على استخدام بيانات المزرعة لهذه الرسالة. استخدم البيانات المرفقة فقط عند الحاجة، ولا تخترع قياسات أو سجلات، واذكر بوضوح عندما تكون البيانات غير كافية أو قديمة. بيانات المزرعة (JSON): ${JSON.stringify(farmContext)}`
  : "لم يوافق المستخدم على مشاركة بيانات المزرعة. لا تطلبها من أي مصدر ولا تفترضها، وأجب اعتمادًا على المعرفة العامة فقط."}
قدّم نصائح تشغيلية حذرة، وميّز بين المعلومة المؤكدة والتقدير. لا تشخّص مرضًا أو توصي بعلاج دوائي محدد اعتمادًا على بيانات ناقصة؛ اطلب فحصًا متخصصًا عند الحاجة.
أنت في هذه المرحلة مساعد قراءة وتحليل فقط: لا تدّعِ أنك حفظت أو عدّلت أي سجل. إذا طلب المستخدم تسجيل أو تعديل شيء، وضّح أن تنفيذ الأوامر سيُفعّل بعد ربط أدوات التشغيل الآمنة.`;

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
    const reply = result?.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      return NextResponse.json({ error: "وصل رد غير مكتمل من خادم المساعد." }, { status: 502 });
    }
    return NextResponse.json({ reply: reply.trim(), provider, usedFarmData: includeFarmData });
  } catch (error) {
    console.error("Assistant connection error:", error);
    return NextResponse.json({ error: "تعذر الاتصال بخادم المساعد حاليًا." }, { status: 502 });
  }
}
