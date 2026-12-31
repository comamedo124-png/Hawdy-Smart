import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const numeric = (v: unknown) => v === undefined || v === null || v === "" ? null : Number(v);
const limits: Record<string, [number,number]> = {
  temperatureC: [-2,50], dissolvedOxygenMgL: [0,50], ph: [0,14],
  ammoniaMgL: [0,100], nitriteMgL: [0,100], salinityPpt: [0,100]
};

export async function POST(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const supplied = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (supplied.length < 32 || supplied.length > 200) return NextResponse.json({ error: "مفتاح الجهاز غير صالح" }, { status: 401 });
  const hash = createHash("sha256").update(supplied).digest("hex");
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || !body.readings || typeof body.readings !== "object") return NextResponse.json({ error: "صيغة القراءة غير صحيحة" }, { status: 400 });
  const r = body.readings;
  const values = {
    temperature: numeric(r.temperatureC), oxygen: numeric(r.dissolvedOxygenMgL),
    ph: numeric(r.ph), ammonia: numeric(r.ammoniaMgL), nitrite: numeric(r.nitriteMgL), salinity: numeric(r.salinityPpt)
  };
  const keys = Object.keys(limits);
  const raw = [r.temperatureC,r.dissolvedOxygenMgL,r.ph,r.ammoniaMgL,r.nitriteMgL,r.salinityPpt];
  if (raw.every(v => v === undefined || v === null || v === "") || raw.some(v => v !== undefined && v !== null && v !== "" && !Number.isFinite(Number(v)))) {
    return NextResponse.json({ error: "أرسل قراءة رقمية واحدة على الأقل" }, { status: 400 });
  }
  for (let i=0;i<keys.length;i++) {
    const v = raw[i], range = limits[keys[i]];
    if (v !== undefined && v !== null && v !== "" && (Number(v)<range[0] || Number(v)>range[1])) return NextResponse.json({ error: "قيمة خارج النطاق المسموح: "+keys[i] }, { status: 400 });
  }
  const measuredAt = body.measuredAt ? new Date(body.measuredAt) : new Date();
  if (!Number.isFinite(measuredAt.getTime()) || measuredAt.getTime() > Date.now()+300000 || measuredAt.getTime() < Date.now()-7*86400000) return NextResponse.json({ error: "وقت القياس غير صالح؛ الحد الأقصى للتأخر 7 أيام" }, { status: 400 });
  const sql = getDb();
  const rows = await sql`WITH device AS (
      SELECT id,farm_id,pond_id FROM sensor_devices
      WHERE token_hash=${hash} AND status='active' LIMIT 1
    ), saved AS (
      INSERT INTO sensor_readings (device_id,farm_id,pond_id,measured_at,temperature_c,dissolved_oxygen_mg_l,ph,ammonia_mg_l,nitrite_mg_l,salinity_ppt,raw_payload)
      SELECT id,farm_id,pond_id,${measuredAt.toISOString()},${values.temperature},${values.oxygen},${values.ph},${values.ammonia},${values.nitrite},${values.salinity},${JSON.stringify(body)}
      FROM device RETURNING device_id,farm_id,pond_id,measured_at,temperature_c,dissolved_oxygen_mg_l,ph,ammonia_mg_l,nitrite_mg_l,salinity_ppt
    ), water AS (
      INSERT INTO water_measurements (pond_id,measured_at,temperature_c,dissolved_oxygen_mg_l,ph,ammonia_mg_l,nitrite_mg_l,salinity_ppt,measured_by,notes)
      SELECT pond_id,measured_at,temperature_c,dissolved_oxygen_mg_l,ph,ammonia_mg_l,nitrite_mg_l,salinity_ppt,'حساس آلي','تم الاستقبال عبر بوابة الحساسات'
      FROM saved RETURNING id
    ), evaluated AS (
      SELECT s.farm_id,s.pond_id,t.metric,t.severity,t.min_value,t.max_value,
        CASE t.metric
          WHEN 'temperature_c' THEN s.temperature_c
          WHEN 'dissolved_oxygen_mg_l' THEN s.dissolved_oxygen_mg_l
          WHEN 'ph' THEN s.ph
          WHEN 'ammonia_mg_l' THEN s.ammonia_mg_l
          WHEN 'nitrite_mg_l' THEN s.nitrite_mg_l
          WHEN 'salinity_ppt' THEN s.salinity_ppt
        END AS actual_value
      FROM saved s JOIN sensor_thresholds t ON t.pond_id=s.pond_id AND t.farm_id=s.farm_id AND t.enabled=true
    ), raised AS (
      INSERT INTO farm_alerts(farm_id,pond_id,alert_type,severity,title,message)
      SELECT farm_id,pond_id,'sensor_threshold_'||metric,severity,
        CASE metric WHEN 'temperature_c' THEN 'تنبيه درجة حرارة المياه'
          WHEN 'dissolved_oxygen_mg_l' THEN 'تنبيه الأكسجين الذائب'
          WHEN 'ph' THEN 'تنبيه الرقم الهيدروجيني'
          WHEN 'ammonia_mg_l' THEN 'تنبيه الأمونيا'
          WHEN 'nitrite_mg_l' THEN 'تنبيه النتريت'
          ELSE 'تنبيه الملوحة' END,
        'القراءة الحالية '||actual_value::text||' خارج الحدود المحددة ('||
        COALESCE(min_value::text,'—')||' إلى '||COALESCE(max_value::text,'—')||').'
      FROM evaluated e WHERE actual_value IS NOT NULL
        AND ((min_value IS NOT NULL AND actual_value<min_value) OR (max_value IS NOT NULL AND actual_value>max_value))
        AND NOT EXISTS (SELECT 1 FROM farm_alerts a WHERE a.farm_id=e.farm_id AND a.pond_id=e.pond_id
          AND a.alert_type='sensor_threshold_'||e.metric AND a.resolved_at IS NULL)
      RETURNING id
    ), resolved AS (
      UPDATE farm_alerts a SET resolved_at=now()
      FROM evaluated e WHERE a.farm_id=e.farm_id AND a.pond_id=e.pond_id
        AND a.alert_type='sensor_threshold_'||e.metric AND a.resolved_at IS NULL
        AND e.actual_value IS NOT NULL
        AND (e.min_value IS NULL OR e.actual_value>=e.min_value)
        AND (e.max_value IS NULL OR e.actual_value<=e.max_value)
      RETURNING a.id
    ), seen AS (
      UPDATE sensor_devices SET last_seen_at=now(),updated_at=now()
      WHERE id IN (SELECT device_id FROM saved) RETURNING id
    ) SELECT saved.*, (SELECT id FROM water LIMIT 1) AS water_measurement_id FROM saved`;
  if (!rows[0]) return NextResponse.json({ error: "الجهاز غير معروف أو موقوف" }, { status: 401 });
  return NextResponse.json({ ok: true, data: rows[0] }, { status: 201 });
}
