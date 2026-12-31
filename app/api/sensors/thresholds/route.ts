import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireFarmAccess } from "@/lib/auth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const roles=["owner","admin","manager","aquaculture_specialist"];
const metrics=["temperature_c","dissolved_oxygen_mg_l","ph","ammonia_mg_l","nitrite_mg_l","salinity_ppt"];
export async function GET(request:NextRequest){
 const farmId=request.nextUrl.searchParams.get("farmId")||"";
 if(!farmId)return NextResponse.json({error:"farmId مطلوب"},{status:400});
 if(!await requireFarmAccess(farmId))return NextResponse.json({error:"غير مصرح"},{status:401});
 const sql=getDb();
 const [thresholds,alerts,devices]=await Promise.all([
  sql`SELECT t.id,t.pond_id,p.name AS pond_name,t.metric,t.min_value,t.max_value,t.enabled,t.severity,t.updated_at
    FROM sensor_thresholds t JOIN ponds p ON p.id=t.pond_id WHERE t.farm_id=${farmId} ORDER BY p.name,t.metric`,
  sql`SELECT id,pond_id,alert_type,severity,title,message,is_read,created_at,resolved_at
    FROM farm_alerts WHERE farm_id=${farmId} AND resolved_at IS NULL ORDER BY created_at DESC LIMIT 100`,
  sql`SELECT d.id,d.name,d.device_code,d.status,d.last_seen_at,p.name AS pond_name
    FROM sensor_devices d JOIN ponds p ON p.id=d.pond_id WHERE d.farm_id=${farmId} ORDER BY d.name`
 ]);
 return NextResponse.json({data:{thresholds,alerts,devices}});
}
export async function PUT(request:NextRequest){
 const body=await request.json().catch(()=>null);
 const farmId=typeof body?.farmId==="string"?body.farmId:"";
 const pondId=typeof body?.pondId==="string"?body.pondId:"";
 const metric=body?.metric;
 const enabled=body?.enabled===true;
 const severity=body?.severity==="critical"?"critical":"warning";
 const parse=(v:unknown)=>v===null||v===""||v===undefined?null:Number(v);
 const min=parse(body?.minValue),max=parse(body?.maxValue);
 if(!farmId||!pondId||!metrics.includes(metric)||!((min===null||Number.isFinite(min))&&(max===null||Number.isFinite(max)))||(min===null&&max===null)||(min!==null&&max!==null&&min>max))
  return NextResponse.json({error:"راجع الحوض والمؤشر والحدود الرقمية؛ يجب إدخال حد واحد على الأقل."},{status:400});
 if(!await requireFarmAccess(farmId,roles))return NextResponse.json({error:"لا تملك صلاحية تعديل حدود التنبيه"},{status:403});
 const sql=getDb();
 const rows=await sql`INSERT INTO sensor_thresholds(farm_id,pond_id,metric,min_value,max_value,enabled,severity)
  SELECT p.farm_id,p.id,${metric},${min},${max},${enabled},${severity} FROM ponds p
  WHERE p.id=${pondId} AND p.farm_id=${farmId} AND p.status<>'inactive'
  ON CONFLICT(pond_id,metric) DO UPDATE SET min_value=EXCLUDED.min_value,max_value=EXCLUDED.max_value,
   enabled=EXCLUDED.enabled,severity=EXCLUDED.severity,updated_at=now()
  RETURNING id,pond_id,metric,min_value,max_value,enabled,severity,updated_at`;
 if(!rows[0])return NextResponse.json({error:"الحوض غير موجود أو غير نشط"},{status:404});
 return NextResponse.json({data:rows[0]});
}
