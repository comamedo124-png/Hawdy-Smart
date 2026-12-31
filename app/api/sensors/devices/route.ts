import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const roles = ["owner", "admin", "manager"];

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  if (!await requireFarmAccess(farmId)) return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
  const sql = getDb();
  const data = await sql`SELECT d.id,d.device_code,d.name,d.status,d.last_seen_at,d.created_at,p.name AS pond_name,
      (d.status='active' AND d.last_seen_at >= now()-interval '10 minutes') AS is_online
    FROM sensor_devices d JOIN ponds p ON p.id=d.pond_id
    WHERE d.farm_id=${farmId} ORDER BY d.created_at DESC`;
  return NextResponse.json({ data });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const pondId = typeof body?.pondId === "string" ? body.pondId : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!farmId || !pondId || !name || name.length > 120) return NextResponse.json({ error: "اسم الجهاز والحوض مطلوبان" }, { status: 400 });
  if (!await requireFarmAccess(farmId, roles)) return NextResponse.json({ error: "لا تملك صلاحية تسجيل جهاز" }, { status: 403 });
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const code = "HW-" + randomBytes(5).toString("hex").toUpperCase();
  const sql = getDb();
  const rows = await sql`INSERT INTO sensor_devices (farm_id,pond_id,name,device_code,token_hash)
    SELECT p.farm_id,p.id,${name},${code},${tokenHash} FROM ponds p
    WHERE p.id=${pondId} AND p.farm_id=${farmId} AND p.status <> 'inactive'
    RETURNING id,device_code,name,status,created_at`;
  if (!rows[0]) return NextResponse.json({ error: "الحوض غير موجود أو غير نشط في هذه المزرعة" }, { status: 404 });
  return NextResponse.json({ data: rows[0], deviceToken: token, warning: "احفظ مفتاح الجهاز الآن؛ لن يظهر مرة أخرى." }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId : "";
  const status = body?.status;
  if (!farmId || !deviceId || !["active","paused","revoked"].includes(status)) return NextResponse.json({ error: "بيانات الحالة غير صحيحة" }, { status: 400 });
  if (!await requireFarmAccess(farmId, roles)) return NextResponse.json({ error: "لا تملك صلاحية تعديل الجهاز" }, { status: 403 });
  const sql = getDb();
  const rows = await sql`UPDATE sensor_devices SET status=${status},updated_at=now()
    WHERE id=${deviceId} AND farm_id=${farmId} RETURNING id,status`;
  if (!rows[0]) return NextResponse.json({ error: "الجهاز غير موجود" }, { status: 404 });
  return NextResponse.json({ data: rows[0] });
}
