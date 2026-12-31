import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const cookieStore = await cookies();
  const token = cookieStore.get("hawdy_session")?.value;
  if (!token) return NextResponse.json({ error: "يلزم تسجيل الدخول" }, { status: 401 });

  const hash = createHash("sha256").update(token as string).digest("hex");
  const sql = getDb();
  const rows = await sql`
    SELECT f.id, f.name, f.location, f.area_feddan, m.role
    FROM app_sessions s
    JOIN app_users u ON u.id = s.user_id AND u.status = 'active'
    JOIN farm_memberships m ON m.user_id = u.id
    JOIN farms f ON f.id = m.farm_id
    WHERE s.token_hash = ${hash} AND s.expires_at > now()
    ORDER BY f.created_at
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  return NextResponse.json({ error: "هذا النظام مخصص لمزرعة الدكتور صالح فقط" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const location = typeof body?.location === "string" ? body.location.trim() : null;
  const area = body?.areaFeddan === "" || body?.areaFeddan == null
    ? null : Number(body.areaFeddan);

  if (!name || name.length > 160 || (location && location.length > 200)) {
    return NextResponse.json({ error: "اسم المزرعة مطلوب وبحد أقصى 160 حرفًا" }, { status: 400 });
  }
  if (area !== null && (!Number.isFinite(area) || Number(area) < 0)) {
    return NextResponse.json({ error: "المساحة غير صحيحة" }, { status: 400 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("hawdy_session")?.value;
  if (!token) return NextResponse.json({ error: "يلزم تسجيل الدخول" }, { status: 401 });
  const hash = createHash("sha256").update(token as string).digest("hex");
  const sql = getDb();

  // Farm creation and owner membership are committed as one database statement.
  const created = (await sql`
    WITH actor AS MATERIALIZED (
      SELECT s.user_id
      FROM app_sessions s
      JOIN app_users u ON u.id = s.user_id AND u.status = 'active'
      WHERE s.token_hash = ${hash} AND s.expires_at > now()
        AND EXISTS (
          SELECT 1 FROM farm_memberships m
          WHERE m.user_id = s.user_id AND m.role IN ('owner', 'admin')
        )
      LIMIT 1
    ), new_farm AS (
      INSERT INTO farms (name, location, area_feddan)
      SELECT ${name}, ${location}, ${area} FROM actor
      RETURNING id, name, location, area_feddan, created_at
    ), membership AS (
      INSERT INTO farm_memberships (farm_id, user_id, role)
      SELECT new_farm.id, actor.user_id, 'owner'
      FROM new_farm CROSS JOIN actor
      RETURNING farm_id
    )
    SELECT new_farm.id, new_farm.name, new_farm.location,
           new_farm.area_feddan, new_farm.created_at
    FROM new_farm JOIN membership ON membership.farm_id = new_farm.id
  `) as unknown as Array<{
    id: string; name: string; location: string | null;
    area_feddan: number | null; created_at: string;
  }>;

  if (!created[0]) {
    return NextResponse.json(
      { error: "انتهت الجلسة أو لا تملك صلاحية إنشاء مزرعة" },
      { status: 403 }
    );
  }
  return NextResponse.json({ data: created[0] }, { status: 201 });
}
