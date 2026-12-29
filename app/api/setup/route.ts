import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes, scryptSync } from "node:crypto";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const farmName = typeof body?.farmName === "string" ? body.farmName.trim() : "";
  const location = typeof body?.location === "string" ? body.location.trim() : null;

  if (!fullName || fullName.length > 120 ||
      !(email.indexOf("@") > 0 && email.lastIndexOf(".") > email.indexOf("@") + 1 && !email.includes(" ")) ||
      password.length < 12 || password.length > 200 ||
      !farmName || farmName.length > 160 ||
      (location && location.length > 200)) {
    return NextResponse.json(
      { error: "أدخل الاسم والبريد واسم المزرعة، وكلمة مرور لا تقل عن 12 حرفًا" },
      { status: 400 }
    );
  }

  const sql = getDb();
  const salt = randomBytes(16).toString("hex");
  const passwordHash = salt + ":" + scryptSync(password, salt, 64).toString("hex");
  const sessionToken = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(sessionToken).digest("hex");

  try {
    // One SQL statement = one PostgreSQL transaction. The advisory lock serializes
    // first-owner setup attempts; user, farm, membership and session commit together.
    const created = (await sql`
      WITH lock_setup AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(72419381)
      ), allowed AS MATERIALIZED (
        SELECT NOT EXISTS (SELECT 1 FROM app_users) AS can_setup
        FROM lock_setup
      ), new_user AS (
        INSERT INTO app_users (full_name, email, password_hash)
        SELECT ${fullName}, ${email}, ${passwordHash}
        FROM allowed WHERE can_setup
        RETURNING id
      ), new_farm AS (
        INSERT INTO farms (name, location)
        SELECT ${farmName}, ${location} FROM new_user
        RETURNING id
      ), membership AS (
        INSERT INTO farm_memberships (farm_id, user_id, role)
        SELECT new_farm.id, new_user.id, 'owner'
        FROM new_farm CROSS JOIN new_user
        RETURNING user_id
      ), new_session AS (
        INSERT INTO app_sessions (user_id, token_hash, expires_at)
        SELECT user_id, ${tokenHash}, now() + interval '7 days'
        FROM membership
        RETURNING user_id
      )
      SELECT new_user.id AS user_id, new_farm.id AS farm_id
      FROM new_user
      CROSS JOIN new_farm
      CROSS JOIN membership
      CROSS JOIN new_session
    `) as unknown as Array<{ user_id: string; farm_id: string }>;

    const row = created[0];
    if (!row) {
      return NextResponse.json(
        { error: "تم إعداد النظام بالفعل أو تعذر إنشاء الحساب الأول" },
        { status: 409 }
      );
    }

    const response = NextResponse.json(
      { ok: true, farmId: row.farm_id, message: "تم إنشاء حساب المالك والمزرعة" },
      { status: 201 }
    );
    response.cookies.set("hawdy_session", sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error) {
    // Do not expose database details or secrets to the browser.
    const message = error instanceof Error && error.message.toLowerCase().includes("idx_app_users_email_lower")
      ? "البريد الإلكتروني مستخدم بالفعل"
      : "تعذر إكمال الإعداد الأول. حاول مرة أخرى";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}
