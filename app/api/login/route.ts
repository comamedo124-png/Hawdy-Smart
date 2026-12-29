import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!email || !password || password.length > 200) return NextResponse.json({ error: "البريد وكلمة المرور مطلوبان" }, { status: 400 });

  const sql = getDb();
  const users = (await sql`SELECT id, password_hash, status FROM app_users WHERE lower(email)=${email} LIMIT 1`) as unknown as Array<{ id: string; password_hash: string; status: string }>;
  const user = users[0] as { id: string; password_hash: string; status: string } | undefined;
  let valid = false;
  if (user?.status === "active") {
    const [salt, expectedHex] = user.password_hash.split(":");
    if (salt && expectedHex) {
      const actual = scryptSync(password, salt, 64);
      const expected = Buffer.from(expectedHex, "hex");
      valid = expected.length === actual.length && timingSafeEqual(expected, actual);
    }
  }
  if (!valid || !user) return NextResponse.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await sql`INSERT INTO app_sessions (user_id, token_hash, expires_at) VALUES (${user.id}, ${tokenHash}, now() + interval '7 days')`;
  const response = NextResponse.json({ ok: true });
  response.cookies.set("hawdy_session", token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
