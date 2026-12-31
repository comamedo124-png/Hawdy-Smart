import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const allowedOrigins = new Set(["https://localhost", "capacitor://localhost"]);
  if (origin && origin !== request.nextUrl.origin && !allowedOrigins.has(origin)) {
    return NextResponse.json({ error: "الطلب غير مسموح" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";
  if (password.length < 12 || password.length > 200) {
    return NextResponse.json({ error: "كلمة المرور يجب أن تكون 12 حرفًا على الأقل" }, { status: 400 });
  }

  const token = (await cookies()).get("hawdy_session")?.value;
  if (!token) return NextResponse.json({ error: "انتهت جلسة المسؤول. سجّل الدخول أولًا" }, { status: 401 });

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const salt = randomBytes(16).toString("hex");
  const passwordHash = salt + ":" + scryptSync(password, salt, 64).toString("hex");
  const sql = getDb();

  const changed = await sql`
    WITH active_owner AS MATERIALIZED (
      SELECT s.user_id
      FROM app_sessions s
      JOIN app_users u ON u.id = s.user_id AND u.status = 'active'
      JOIN farm_memberships m ON m.user_id = u.id AND m.role = 'owner'
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > now()
      LIMIT 1
    ), updated_user AS (
      UPDATE app_users
      SET password_hash = ${passwordHash}
      WHERE id IN (SELECT user_id FROM active_owner)
      RETURNING id
    ), revoked_sessions AS (
      DELETE FROM app_sessions
      WHERE user_id IN (SELECT id FROM updated_user)
        AND token_hash <> ${tokenHash}
      RETURNING id
    )
    SELECT id FROM updated_user
  `;

  if (!Array.isArray(changed) || changed.length !== 1) {
    return NextResponse.json({ error: "يلزم وجود جلسة مسؤول نشطة لإعادة تعيين كلمة المرور" }, { status: 401 });
  }
  return NextResponse.json({ ok: true, message: "تم تحديث كلمة المرور للحساب الحالي. ستظل هذه الجلسة مفتوحة." });
}
