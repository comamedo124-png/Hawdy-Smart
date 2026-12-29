import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  if (!farmId) return NextResponse.json({ error: "farmId مطلوب" }, { status: 400 });
  const access = await requireFarmAccess(farmId);
  if (!access) return NextResponse.json({ error: "غير مصرح أو انتهت الجلسة" }, { status: 401 });
  const sql = getDb();
  const rows = await sql`
    SELECT p.id, p.farm_id, p.name, p.pond_type, p.area_m2, p.water_depth_m,
           p.species, p.status, p.notes, p.created_at, p.updated_at
    FROM ponds p WHERE p.farm_id=${farmId}
      AND p.status <> 'inactive'
    ORDER BY p.created_at DESC
  `;
  return NextResponse.json({ data: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!farmId || !name || name.length > 120) return NextResponse.json({ error: "المزرعة واسم الحوض مطلوبان" }, { status: 400 });
  const access = await requireFarmAccess(farmId, ["owner","admin","manager","aquaculture_specialist"]);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية إضافة حوض" }, { status: 403 });
  const area = body.areaM2 == null || body.areaM2 === "" ? null : Number(body.areaM2);
  const depth = body.waterDepthM == null || body.waterDepthM === "" ? null : Number(body.waterDepthM);
  if ((area !== null && (!Number.isFinite(area) || area <= 0)) || (depth !== null && (!Number.isFinite(depth) || depth <= 0))) {
    return NextResponse.json({ error: "المساحة والعمق يجب أن يكونا أرقامًا موجبة" }, { status: 400 });
  }
  const sql = getDb();
  try {
    const rows = (await sql`
      INSERT INTO ponds (farm_id, name, pond_type, area_m2, water_depth_m, species, notes)
      VALUES (${farmId}, ${name}, ${body.pondType || "ترابي"}, ${area}, ${depth},
              ${typeof body.species === "string" ? body.species : null},
              ${typeof body.notes === "string" ? body.notes : null})
      RETURNING id, farm_id, name, pond_type, area_m2, water_depth_m, species, status, created_at
    `) as unknown as Array<Record<string, unknown>>;
    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("ponds_farm_id_name_key")
      ? "يوجد حوض بنفس الاسم داخل هذه المزرعة" : "تعذر حفظ الحوض";
    return NextResponse.json({ error: message }, { status: 409 });
  }
}

export async function PATCH(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const farmId = typeof body?.farmId === "string" ? body.farmId : "";
  const pondId = typeof body?.pondId === "string" ? body.pondId : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!farmId || !pondId || !name || name.length > 120) return NextResponse.json({ error: "بيانات التعديل غير مكتملة" }, { status: 400 });
  const access = await requireFarmAccess(farmId, ["owner","admin","manager","aquaculture_specialist"]);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية تعديل الحوض" }, { status: 403 });
  const area = body.areaM2 == null || body.areaM2 === "" ? null : Number(body.areaM2);
  const depth = body.waterDepthM == null || body.waterDepthM === "" ? null : Number(body.waterDepthM);
  if ((area !== null && (!Number.isFinite(area) || area <= 0)) || (depth !== null && (!Number.isFinite(depth) || depth <= 0))) return NextResponse.json({ error: "المساحة والعمق يجب أن يكونا موجبين" }, { status: 400 });
  const sql = getDb();
  const rows = (await sql`
    UPDATE ponds SET name=${name}, pond_type=${body.pondType || "ترابي"},
      area_m2=${area}, water_depth_m=${depth},
      species=${typeof body.species === "string" ? body.species : null},
      notes=${typeof body.notes === "string" ? body.notes : null}, updated_at=now()
    WHERE id=${pondId} AND farm_id=${farmId}
    RETURNING id, farm_id, name, pond_type, area_m2, water_depth_m, species, status, updated_at
  `) as unknown as Array<Record<string, unknown>>;
  if (!rows[0]) return NextResponse.json({ error: "الحوض غير موجود" }, { status: 404 });
  return NextResponse.json({ data: rows[0] });
}

export async function DELETE(request: NextRequest) {
  const farmId = request.nextUrl.searchParams.get("farmId") || "";
  const pondId = request.nextUrl.searchParams.get("pondId") || "";
  if (!farmId || !pondId) return NextResponse.json({ error: "farmId وpondId مطلوبان" }, { status: 400 });
  const access = await requireFarmAccess(farmId, ["owner","admin","manager"]);
  if (!access) return NextResponse.json({ error: "لا تملك صلاحية أرشفة الحوض" }, { status: 403 });
  const sql = getDb();
  const rows = (await sql`
    UPDATE ponds SET status='inactive', updated_at=now()
    WHERE id=${pondId} AND farm_id=${farmId}
    RETURNING id
  `) as unknown as Array<{ id: string }>;
  if (!rows[0]) return NextResponse.json({ error: "الحوض غير موجود" }, { status: 404 });
  return NextResponse.json({ ok: true, message: "تم إيقاف الحوض دون حذف سجلاته" });
}
