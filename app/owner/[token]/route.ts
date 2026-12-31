import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const expected = process.env.HAWDY_ACCESS_TOKEN || "";
  if (!expected || token.length !== expected.length) return new NextResponse("الرابط غير صالح أو تم إلغاؤه.", { status: 404 });
  if (!timingSafeEqual(Buffer.from(token), Buffer.from(expected))) return new NextResponse("الرابط غير صالح أو تم إلغاؤه.", { status: 404 });
  try {
    const sql = getDb();
    const sessionToken = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(sessionToken).digest("hex");
    const rows = await sql`
      WITH eligible_owner AS MATERIALIZED (
        SELECT u.id AS user_id FROM app_users u
        JOIN farm_memberships m ON m.user_id = u.id AND m.role = 'owner'
        WHERE u.status = 'active' AND (SELECT count(*) FROM farms) = 1
        ORDER BY u.created_at LIMIT 1
      )
      INSERT INTO app_sessions (user_id, token_hash, expires_at)
      SELECT user_id, ${tokenHash}, now() + interval '7 days' FROM eligible_owner
      RETURNING user_id
    `;
    if (!Array.isArray(rows) || rows.length !== 1) return new NextResponse("تعذر فتح مزرعة الدكتور صالح. راجع إعداد حساب المالك.", { status: 503 });
    const response = NextResponse.redirect(new URL("/", request.url), 303);
    response.cookies.set("hawdy_session", sessionToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 7 });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch { return new NextResponse("تعذر الاتصال بقاعدة البيانات. حاول مرة أخرى.", { status: 503 }); }
}