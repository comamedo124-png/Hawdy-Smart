import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const token = (await import("next/headers")).cookies().get("hawdy_session")?.value;
  if (!token) return NextResponse.json({ error: "يلزم تسجيل الدخول" }, { status: 401 });
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update(token).digest("hex");
  const sql = getDb();
  const rows = await sql`
    SELECT f.id, f.name, f.location, f.area_feddan, m.role
    FROM app_sessions s
    JOIN app_users u ON u.id=s.user_id AND u.status='active'
    JOIN farm_memberships m ON m.user_id=u.id
    JOIN farms f ON f.id=m.farm_id
    WHERE s.token_hash=${hash} AND s.expires_at > now()
    ORDER BY f.created_at
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 160) return NextResponse.json({ error: "اسم المزرعة مطلوب وبحد أقصى 160 حرفًا" }, { status: 400 });
  const token = (await import("next/headers")).cookies().get("hawdy_session")?.value;
  if (!token) return NextResponse.json({ error: "يلزم تسجيل الدخول" }, { status: 401 });
  const { createHash } = await import("node:crypto");
  const hash = createHash("sha256").update(token).digest("hex");
  const sql = getDb();
  const users = (await sql`SELECT user_id FROM app_sessions WHERE token_hash=${hash} AND expires_at > now()`) as unknown as Array<{ user_id: string }>;
  if (!users[0]) return NextResponse.json({ error: "انتهت الجلسة" }, { status: 401 });
  const userId = (users[0] as { user_id: string }).user_id;
  const access = (await sql`SELECT role FROM farm_memberships WHERE user_id=${userId} AND role IN ('owner','admin') LIMIT 1`) as unknown as Array<{ role: string }>;
  if (!access[0]) return NextResponse.json({ error: "لا تملك صلاحية إنشاء مزرعة" }, { status: 403 });
  const location = typeof body.location === "string" ? body.location.trim() : null;
  const area = body.areaFeddan === "" || body.areaFeddan == null ? null : Number(body.areaFeddan);
  if (area !== null && (!Number.isFinite(area) || area < 0)) return NextResponse.json({ error: "المساحة غير صحيحة" }, { status: 400 });
  const created = (await sql`INSERT INTO farms (name, location, area_feddan) VALUES (${name}, ${location}, ${area}) RETURNING id, name, location, area_feddan, created_at`) as unknown as Array<{ id: string; name: string; location: string | null; area_feddan: number | null; created_at: string }>;
  const farm = created[0] as { id: string };
  await sql`INSERT INTO farm_memberships (farm_id, user_id, role) VALUES (${farm.id}, ${userId}, 'owner')`;
  return NextResponse.json({ data: created[0] }, { status: 201 });
}
