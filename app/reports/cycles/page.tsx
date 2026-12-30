"use client";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowRight,BarChart3,RefreshCw,Scale,Wallet,Wheat,Fish} from "lucide-react";
type Farm={id:string;name:string};
type Cycle={id:string;cycle_name:string;species:string;status:string;stocking_date:string;initial_fish_count:number;initial_avg_weight_g:number|null;pond_name:string;feed_kg:number;feed_cost_egp:number;cycle_expenses_egp:number;dead_fish:number;sold_kg:number;revenue_egp:number;recorded_direct_cost_egp:number;contribution_egp:number};
async function api<T>(url:string):Promise<T>{const r=await fetch(url,{cache:"no-store"});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"تعذر تحميل التقرير");return j as T}
const n=(v:unknown)=>Number(v||0).toLocaleString("ar-EG",{maximumFractionDigits:2});
const egp=(v:unknown)=>n(v)+" ج.م";
export default function CycleReportsPage(){
 const [farms,setFarms]=useState<Farm[]>([]),[farmId,setFarmId]=useState("");
 const [rows,setRows]=useState<Cycle[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async(id:string)=>{if(!id)return;const r=await api<{data:Cycle[]}>(`/api/reports/cycles?farmId=${encodeURIComponent(id)}`);setRows(r.data||[])},[]);
 useEffect(()=>{let live=true;(async()=>{try{const f=await api<{data:Farm[]}>("/api/farms");if(!live)return;setFarms(f.data||[]);const id=f.data?.[0]?.id||"";setFarmId(id);if(id)await load(id)}catch(e){if(live)setError(e instanceof Error?e.message:"تعذر التحميل")}finally{if(live)setLoading(false)}})();return()=>{live=false}},[load]);
 useEffect(()=>{if(!loading&&farmId)load(farmId).catch(e=>setError(e.message))},[farmId,loading,load]);
 const totalRevenue=rows.reduce((a,r)=>a+Number(r.revenue_egp||0),0);
 const totalCosts=rows.reduce((a,r)=>a+Number(r.recorded_direct_cost_egp||0),0);
 const totalFeed=rows.reduce((a,r)=>a+Number(r.feed_kg||0),0);
 const totalDead=rows.reduce((a,r)=>a+Number(r.dead_fish||0),0);
 if(loading)return <main dir="rtl" className="grid min-h-screen place-items-center"><RefreshCw className="animate-spin"/> جارٍ إعداد التقرير…</main>;
 return <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
 <header className="border-b bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-700 text-white"><BarChart3/></div><div><h1 className="font-black">تقارير دورات التربية</h1><p className="text-xs text-slate-500">التكلفة المباشرة والمبيعات والعلف والنفوق لكل دورة</p></div></div><div className="flex gap-2"><Link href="/insights" className="rounded-xl bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-800">مركز التحليلات</Link><Link href="/" className="flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold"><ArrowRight size={15}/> لوحة المزرعة</Link></div></div></header>
 <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
 {error&&<div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
 <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4"><div><h2 className="font-black">مقارنة أداء الدورات</h2><p className="mt-1 text-xs text-slate-500">الأرقام مستخرجة من سجلات المزرعة المرتبطة بكل دورة فقط.</p></div><div className="flex gap-2">{farms.length>1&&<select value={farmId} onChange={e=>setFarmId(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}<button onClick={()=>load(farmId).catch(e=>setError(e.message))} className="rounded-xl border p-2.5"><RefreshCw size={17}/></button></div></div>
 {!farms.length||!rows.length?<div className="rounded-2xl border border-dashed bg-white p-10 text-center text-sm text-slate-500">لا توجد دورات مسجلة لهذه المزرعة حتى الآن.</div>:<>
 <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={<Wallet/>} label="إجمالي المبيعات" value={egp(totalRevenue)}/><Kpi icon={<Scale/>} label="التكاليف المباشرة المسجلة" value={egp(totalCosts)}/><Kpi icon={<Wheat/>} label="العلف المسجل" value={n(totalFeed)+" كجم"}/><Kpi icon={<Fish/>} label="النفوق المسجل" value={n(totalDead)+" سمكة"}/></section>
 <div className="overflow-hidden rounded-2xl border bg-white"><div className="border-b p-5"><h3 className="font-black">تفاصيل كل دورة</h3><p className="mt-1 text-xs text-slate-500">المساهمة = المبيعات المسجلة − العلف المسجل − المصروفات المرتبطة بالدورة.</p></div><div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-right text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr>{["الدورة / الحوض","الحالة","الأسماك عند البداية","النفوق","العلف كجم","تكلفة العلف","مصروفات الدورة","المبيعات كجم","الإيراد","المساهمة الأولية"].map(x=><th key={x} className="px-3 py-3">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t"><td className="px-3 py-4"><p className="font-bold">{r.cycle_name}</p><p className="text-xs text-slate-500">{r.pond_name} · {r.species}</p></td><td className="px-3 py-4">{r.status==="active"?"نشطة":r.status==="completed"?"مكتملة":"ملغاة"}</td><td className="px-3 py-4">{n(r.initial_fish_count)}</td><td className="px-3 py-4">{n(r.dead_fish)}</td><td className="px-3 py-4">{n(r.feed_kg)}</td><td className="px-3 py-4">{egp(r.feed_cost_egp)}</td><td className="px-3 py-4">{egp(r.cycle_expenses_egp)}</td><td className="px-3 py-4">{n(r.sold_kg)}</td><td className="px-3 py-4">{egp(r.revenue_egp)}</td><td className={`px-3 py-4 font-black ${Number(r.contribution_egp)>=0?"text-emerald-700":"text-rose-700"}`}>{egp(r.contribution_egp)}</td></tr>)}</tbody></table></div></div>
 <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-7 text-amber-950"><strong>ملاحظة محاسبية مهمة:</strong> هذه مساهمة تشغيلية أولية وليست صافي ربح نهائيًا. لا تشمل المصروفات العامة غير المرتبطة بدورة، أو تكلفة الزريعة/الأصول إن لم تسجل ضمن مصروفات الدورة، كما أن تكلفة العلف تحتسب من سجلات العلف التي لها تكلفة وحدة. لا يمكن حساب تكلفة الكيلو المنتج أو معامل التحويل الغذائي (FCR) بدقة قبل تسجيل وزن الحصاد والكمية المنتجة الفعلية.</div>
 </>}
 </div></main>
}
function Kpi({icon,label,value}:{icon:React.ReactNode;label:string;value:string}){return <div className="rounded-2xl border bg-white p-5"><div className="flex items-center justify-between text-sm text-slate-500">{label}<span className="text-teal-700">{icon}</span></div><p className="mt-3 text-2xl font-black">{value}</p></div>}
