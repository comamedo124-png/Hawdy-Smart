import { NextRequest, NextResponse } from "next/server";
import { POST as createPond } from "@/app/api/ponds/route";
import { POST as createCycle } from "@/app/api/cycles/route";
import { POST as createOperation } from "@/app/api/operations/route";
import { POST as createGrowthSample } from "@/app/api/growth-samples/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Narrow execution gateway for assistant-approved actions.
 * All authorization, farm ownership, validation and SQL remain in the
 * existing domain routes. This endpoint never accepts SQL or arbitrary URLs.
 */
const handlers = {
  pond: createPond,
  cycle: createCycle,
  feed: createOperation,
  water: createOperation,
  mortality: createOperation,
  growth_sample: createGrowthSample,
} as const;

type ActionType = keyof typeof handlers;

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body || body.confirmed !== true || typeof body.action !== "string") {
    return NextResponse.json(
      { error: "يجب تأكيد العملية صراحةً قبل التنفيذ." },
      { status: 400 }
    );
  }

  const action = body.action as ActionType;
  if (!Object.prototype.hasOwnProperty.call(handlers, action)) {
    return NextResponse.json({ error: "نوع العملية غير مسموح." }, { status: 400 });
  }

  const payload = body.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "تفاصيل العملية غير صحيحة." }, { status: 400 });
  }

  // The destination handler is selected only from the fixed allowlist above.
  // It performs the authoritative session, role, farm and field validation.
  const target = action === "pond" ? "/api/ponds"
    : action === "cycle" ? "/api/cycles"
    : action === "growth_sample" ? "/api/growth-samples"
    : "/api/operations";
  const forwardedBody = action === "feed" || action === "water" || action === "mortality"
    ? { ...payload, type: action }
    : payload;

  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.set("content-type", "application/json");
  forwardedHeaders.delete("content-length");
  const forwarded = new NextRequest(new URL(target, request.url), {
    method: "POST",
    headers: forwardedHeaders,
    body: JSON.stringify(forwardedBody),
  });

  try {
    const response = await handlers[action](forwarded);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      return NextResponse.json(
        { ok: false, error: result.error || "تعذر تنفيذ العملية." },
        { status: response.status }
      );
    }
    return NextResponse.json({ ok: true, data: result.data ?? result, message: "تم حفظ العملية والتحقق من استجابة قاعدة البيانات." }, { status: response.status });
  } catch (error) {
    console.error("Assistant execution failed:", error);
    return NextResponse.json({ ok: false, error: "حدث خطأ أثناء تنفيذ العملية. تحقق من السجل قبل إعادة المحاولة." }, { status: 500 });
  }
}
