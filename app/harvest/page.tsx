"use client";

import AppNav from "@/components/AppNav";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowRight,ClipboardList,RefreshCw,Scale,Plus} from "lucide-react";

type Farm={id:string;name:string};
type Cycle={id:string;name:string;pond_name:string;species:string;status:string};
type Harvest={id:string;cycle_id:string;cycle_name:string;pond_name:string;harvested_at:string;harvested_fish_count:number;harvested_weight_kg:number;rejected_fish_count:number;rejected_weight_kg:number;notes:string|null};
async function api<T>(url:string,init?:RequestInit):Promise<T>{const r=await fetch(url,{...init,cache:"no-store",headers:{"Content-Type":"application/json",...(init?.headers||{})}});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"تعذر تنفيذ الطلب");return j as T}
const fmt=(v:unknown)=>Number(v||0).toLocaleString("ar-EG",{maximumFractionDigits:2});
const localDateTime=()=>{const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};

export default function HarvestPage(){
 const [farms,setFarms]=useState<Farm[]>([]),[farmId,setFarmId]=useState("");
 const [cycles,setCycles]=useState<Cycle[]>([]),[rows,setRows]=useState<Harvest[]>([]);
 const [cycleId,setCycleId]=useState(""),[date,setDate]=useState(localDateTime());
 const [fish,setFish]=useState(""),[weight,setWeight]=useState(""),[rejectFish,setRejectFish]=useState("0"),[rejectWeight,setRejectWeight]=useState("0"),[notes,setNotes]=useState("");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");
 const load=useCallback(async(id:string)=>{if(!id)return;const [c,h]=await Promise.all([api<{data:Cycle[]}>(`/api/cycles?farmId=${encodeURIComponent(id)}`),api<{data:Harvest[]}>(`/api/harvest?farmId=${encodeURIComponent(id)}`)]);setCycles(c.data||[]);setRows(h.data||[]);if(!c.data?.some(x=>x.id===cycleId))setCycleId(c.data?.[0]?.id||"")},[cycleId]);
 useEffect(()=>{let live=true;(async()=>{try{const f=await api<{data:Farm[]}>("/api/farms");if(!live)return;setFarms(f.data||[]);const id=f.data?.[0]?.id||"";setFarmId(id);if(id){const [c,h]=await Promise.all([api<{data:Cycle[]}>(`/api/cycles?farmId=${encodeURIComponent(id)}`),api<{data:Harvest[]}>(`/api/harvest?farmId=${encodeURIComponent(id)}`)]);if(live){setCycles(c.data||[]);setRows(h.data||[]);setCycleId(c.data?.[0]?.id||"")}}}catch(e){if(live)setError(e instanceof Error?e.message:"تعذر التحميل")}finally{if(live)setLoading(false)}})();return()=>{live=false}},[]);
 useEffect(()=>{if(!loading&&farmId)load(farmId).catch(e=>setError(e.message))},[farmId,loading,load]);
 async function submit(e:React.FormEvent){e.preventDefault();setError("");setSuccess("");setSaving(true);try{await api("/api/harvest",{method:"POST",body:JSON.stringify({farmId,cycleId,harvestedAt:new Date(date).toISOString(),harvestedFishCount:fish,harvestedWeightKg:weight,rejectedFishCount:rejectFish,rejectedWeightKg:rejectWeight,notes})});setFish("");setWeight("");setRejectFish("0");setRejectWeight("0");setNotes("");setSuccess("تم تسجيل الحصاد بنجاح.");await load(farmId)}catch(e){setError(e instanceof Error?e.message:"تعذر حفظ الحصاد")}finally{setSaving(false)}}
 const totalKg=rows.reduce((s,r)=>s+Number(r.harvested_weight_kg),0);
 if(loading)return <main dir="rtl" className="grid min-h-screen place-items-center"><RefreshCw className="animate-spin"/> جارٍ تحميل سجلات الحصاد…</main>;
 return <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
      <AppNav /><header className="page-header border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-700 text-white"><Scale/></div><div><h1 className="font-black">الحصاد والإنتاج الفعلي</h1><p className="text-xs text-slate-500">تسجيل الوزن والعدد والكمية المستبعدة</p></div></div><Link href="/reports/cycles" className="flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold"><ArrowRight size={15}/> تقارير الدورات</Link></div></header>
 <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
 {error&&<div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}{success&&<div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</div>}
 <section className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">عدد سجلات الحصاد</p><p className="mt-2 text-2xl font-black">{fmt(rows.length)}</p></div><div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">إجمالي الوزن المسجل</p><p className="mt-2 text-2xl font-black">{fmt(totalKg)} كجم</p></div><div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">الوزن الصافي بعد الاستبعاد</p><p className="mt-2 text-2xl font-black">{fmt(rows.reduce((s,r)=>s+Number(r.harvested_weight_kg)-Number(r.rejected_weight_kg),0))} كجم</p></div></section>
 <section className="rounded-2xl border bg-white p-5"><div className="mb-4 flex items-center gap-2"><Plus className="text-blue-700"/><h2 className="font-black">تسجيل حصاد جديد</h2></div>
 {!farms.length?<p className="text-sm text-slate-500">لا توجد مزرعة مرتبطة بحسابك.</p>:!cycles.length?<p className="text-sm text-slate-500">لا توجد دورات تربية متاحة. أنشئ دورة أولًا ثم سجل الحصاد.</p>:<form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
 <label className="space-y-1 text-sm font-bold">المزرعة{farms.length>1?<select value={farmId} onChange={e=>setFarmId(e.target.value)} className="w-full rounded-xl border p-3 font-normal">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>:<div className="rounded-xl bg-slate-50 p-3 font-normal">{farms[0]?.name}</div>}</label>
 <label className="space-y-1 text-sm font-bold">دورة التربية<select required value={cycleId} onChange={e=>setCycleId(e.target.value)} className="w-full rounded-xl border p-3 font-normal">{cycles.filter(c=>c.status!=="cancelled").map(c=><option key={c.id} value={c.id}>{c.name} — {c.pond_name}</option>)}</select></label>
 <label className="space-y-1 text-sm font-bold">تاريخ ووقت الحصاد<input required type="datetime-local" value={date} onChange={e=>setDate(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <label className="space-y-1 text-sm font-bold">عدد الأسماك المحصودة<input required min="1" step="1" type="number" value={fish} onChange={e=>setFish(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <label className="space-y-1 text-sm font-bold">إجمالي الوزن (كجم)<input required min="0.001" step="0.001" type="number" value={weight} onChange={e=>setWeight(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <label className="space-y-1 text-sm font-bold">عدد الأسماك المستبعدة<input min="0" step="1" type="number" value={rejectFish} onChange={e=>setRejectFish(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <label className="space-y-1 text-sm font-bold">وزن المستبعد (كجم)<input min="0" step="0.001" type="number" value={rejectWeight} onChange={e=>setRejectWeight(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <label className="space-y-1 text-sm font-bold sm:col-span-2">ملاحظات<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} className="w-full rounded-xl border p-3 font-normal"/></label>
 <div className="flex items-end"><button disabled={saving||!cycleId} className="w-full rounded-xl bg-blue-700 px-5 py-3 font-bold text-white disabled:opacity-50">{saving?"جارٍ الحفظ…":"حفظ سجل الحصاد"}</button></div>
 </form>}</section>
 <section className="overflow-hidden rounded-2xl border bg-white"><div className="flex items-center gap-2 border-b p-5"><ClipboardList className="text-blue-700"/><h2 className="font-black">سجل الحصاد</h2></div>{!rows.length?<p className="p-8 text-center text-sm text-slate-500">لم يتم تسجيل حصاد بعد.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[850px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["التاريخ","الدورة / الحوض","عدد المحصود","الوزن الإجمالي","المستبعد (عدد)","المستبعد (كجم)","الوزن الصافي"].map(x=><th key={x} className="px-3 py-3">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t"><td className="px-3 py-3">{new Date(r.harvested_at).toLocaleString("ar-EG")}</td><td className="px-3 py-3 font-bold">{r.cycle_name}<p className="text-xs font-normal text-slate-500">{r.pond_name}</p></td><td className="px-3 py-3">{fmt(r.harvested_fish_count)}</td><td className="px-3 py-3">{fmt(r.harvested_weight_kg)} كجم</td><td className="px-3 py-3">{fmt(r.rejected_fish_count)}</td><td className="px-3 py-3">{fmt(r.rejected_weight_kg)} كجم</td><td className="px-3 py-3 font-bold">{fmt(Number(r.harvested_weight_kg)-Number(r.rejected_weight_kg))} كجم</td></tr>)}</tbody></table></div>}</section>
 <p className="text-xs leading-6 text-slate-500">كل سجل يمثل دفعة حصاد مستقلة؛ يمكن تسجيل أكثر من دفعة للدورة نفسها. لا يتم تعديل المخزون أو المبيعات تلقائيًا عند تسجيل الحصاد.</p>
 </div></main>
}
