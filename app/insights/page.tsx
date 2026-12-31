"use client";

import AppNav from "@/components/AppNav";

import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {Activity,ArrowDownLeft,ArrowRight,ArrowUpRight,Boxes,Droplets,Fish,RefreshCw,Wallet,Wheat} from "lucide-react";

type Farm={id:string;name:string};
type Row={id:string;[key:string]:unknown};
type Summary={
 cycles:{active_cycles:number;stocked_fish:number};
 feed:{total_kg:number;estimated_cost_egp:number;entries:number};
 mortality:{fish_count:number;entries:number};
 water:Row[];
 finance:{sales_egp:number;expenses_egp:number};
 inventory:Row[];
 recentSales:Row[];
 recentExpenses:Row[];
};
async function api<T>(url:string):Promise<T>{const r=await fetch(url,{cache:"no-store"});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"تعذر تحميل البيانات");return j as T}
const n=(v:unknown)=>Number(v||0).toLocaleString("ar-EG",{maximumFractionDigits:2});
const money=(v:unknown)=>n(v)+" ج.م";
const dt=(v:unknown)=>v?new Date(String(v)).toLocaleDateString("ar-EG"):"—";

export default function InsightsPage(){
 const [farms,setFarms]=useState<Farm[]>([]);
 const [farmId,setFarmId]=useState("");
 const [summary,setSummary]=useState<Summary|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async(id:string)=>{if(!id)return;const r=await api<{data:Summary}>(`/api/insights?farmId=${encodeURIComponent(id)}`);setSummary(r.data)},[]);
 useEffect(()=>{let live=true;(async()=>{try{const f=await api<{data:Farm[]}>("/api/farms");if(!live)return;setFarms(f.data||[]);const id=f.data?.[0]?.id||"";setFarmId(id);if(id)await load(id)}catch(e){if(live)setError(e instanceof Error?e.message:"تعذر التحميل")}finally{if(live)setLoading(false)}})();return()=>{live=false}},[load]);
 useEffect(()=>{if(!loading&&farmId)load(farmId).catch(e=>setError(e.message))},[farmId,loading,load]);
 if(loading)return <main dir="rtl" className="grid min-h-screen place-items-center bg-slate-50"><RefreshCw className="animate-spin"/> جارٍ تجهيز المؤشرات…</main>;
 const s=summary;
 const alerts: {id:string; pond:string; text:string; date:unknown}[]=(s?.water||[]).flatMap(w=>{
  const out: {id:string; pond:string; text:string; date:unknown}[]=[];
  if(w.dissolved_oxygen_mg_l!=null&&Number(w.dissolved_oxygen_mg_l)<4)out.push({id:String(w.id)+"o",pond:String(w.pond_name||"الحوض"),text:"الأكسجين الذائب أقل من 4 mg/L",date:w.measured_at});
  if(w.ph!=null&&(Number(w.ph)<6.5||Number(w.ph)>9))out.push({id:String(w.id)+"p",pond:String(w.pond_name||"الحوض"),text:"قيمة pH خارج نطاق المراجعة 6.5–9",date:w.measured_at});
  return out;
 });
 const low=(s?.inventory||[]).filter(x=>Number(x.quantity)<=Number(x.reorder_level));
 const net=Number(s?.finance.sales_egp||0)-Number(s?.finance.expenses_egp||0);
 return <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
      <AppNav />
  <header className="page-header border-b bg-white"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
   <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-700 text-white"><Activity/></div><div><h1 className="font-black">مركز التحليلات</h1><p className="text-xs text-slate-500">ملخص الأداء التشغيلي والمالي للمزرعة</p></div></div>
   <div className="flex items-center gap-2"><Link href="/operations" className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-800">سجلات التشغيل</Link><Link href="/" className="flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold"><ArrowRight size={15}/> لوحة المزرعة</Link></div>
  </div></header>
  <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
   {error&&<div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
   <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4"><div><h2 className="font-black">الأداء الحالي</h2><p className="mt-1 text-xs text-slate-500">المؤشرات محسوبة من السجلات المحفوظة فقط، ولا توجد بيانات افتراضية.</p></div><div className="flex gap-2">{farms.length>1&&<select value={farmId} onChange={e=>setFarmId(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}<button onClick={()=>load(farmId).catch(e=>setError(e.message))} className="rounded-xl border p-2.5"><RefreshCw size={17}/></button></div></div>
   {!farms.length||!s?<div className="rounded-2xl border border-dashed bg-white p-10 text-center">لا توجد مزرعة أو بيانات متاحة لهذا الحساب.</div>:<>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
     <Kpi icon={<Fish/>} label="دورات التربية النشطة" value={n(s.cycles.active_cycles)} hint={n(s.cycles.stocked_fish)+" سمكة عند بداية الدورات النشطة"}/>
     <Kpi icon={<Wheat/>} label="العلف المسجل هذا الشهر" value={n(s.feed.total_kg)+" كجم"} hint={n(s.feed.entries)+" سجل علف"}/>
     <Kpi icon={<Activity/>} label="النفوق المسجل هذا الشهر" value={n(s.mortality.fish_count)+" سمكة"} hint={n(s.mortality.entries)+" سجل نفوق"}/>
     <Kpi icon={<Droplets/>} label="قياسات المياه آخر 7 أيام" value={n(s.water.length)} hint="قراءات محفوظة في قاعدة البيانات"/>
    </section>
    <section className="grid gap-3 lg:grid-cols-3">
     <div className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2 text-sm font-bold text-slate-500"><ArrowDownLeft className="text-emerald-700"/> مبيعات الشهر</div><p className="mt-3 text-2xl font-black">{money(s.finance.sales_egp)}</p></div>
     <div className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2 text-sm font-bold text-slate-500"><ArrowUpRight className="text-rose-700"/> مصروفات الشهر</div><p className="mt-3 text-2xl font-black">{money(s.finance.expenses_egp)}</p></div>
     <div className="rounded-2xl border bg-white p-5"><div className="flex items-center gap-2 text-sm font-bold text-slate-500"><Wallet/> صافي الفرق المبدئي</div><p className={`mt-3 text-2xl font-black ${net>=0?"text-emerald-700":"text-rose-700"}`}>{money(net)}</p><p className="mt-1 text-[11px] text-slate-400">المبيعات ناقص المصروفات المسجلة فقط، وليس صافي ربح محاسبي.</p></div>
    </section>
    <section className="grid gap-4 lg:grid-cols-2">
     <div className="rounded-2xl border bg-white p-5"><div className="mb-3 flex items-center justify-between"><h3 className="font-black">تنبيهات جودة المياه</h3><Droplets className="text-sky-700"/></div>{alerts.length?alerts.map(a=><div key={a.id} className="mb-2 rounded-xl border border-amber-100 bg-amber-50 p-3"><p className="text-sm font-bold text-amber-900">{a.pond}: {a.text}</p><p className="mt-1 text-xs text-amber-800">{dt(a.date)} · راجع القياس وأعد الاختبار حسب ظروف الحوض.</p></div>):<p className="text-sm text-slate-500">لا توجد قراءات حديثة تطابق قواعد المراجعة الأولية المعروضة.</p>}<p className="mt-3 text-[11px] leading-5 text-slate-400">هذه مؤشرات تنبيه أولية وليست تشخيصًا. يجب تفسير القراءات وفق نوع السمك والحرارة والملوحة وطريقة القياس.</p></div>
     <div className="rounded-2xl border bg-white p-5"><div className="mb-3 flex items-center justify-between"><h3 className="font-black">تنبيهات المخزون</h3><Boxes className="text-orange-700"/></div>{low.length?low.map(x=><div key={String(x.id)} className="flex items-center justify-between gap-3 border-b py-2 last:border-0"><div><p className="text-sm font-bold">{String(x.name)}</p><p className="text-xs text-slate-500">{String(x.category)} · حد إعادة الطلب {n(x.reorder_level)} {String(x.unit)}</p></div><span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700">{n(x.quantity)} {String(x.unit)}</span></div>):<p className="text-sm text-slate-500">لا توجد أصناف مسجلة تحت حد إعادة الطلب.</p>}</div>
    </section>
    <section className="grid gap-4 lg:grid-cols-2">
     <Records title="آخر المبيعات" rows={s.recentSales} fields={["sale_date","buyer_name","quantity_kg","total_amount_egp"]} labels={["التاريخ","العميل","الكمية كجم","الإجمالي"]}/>
     <Records title="آخر المصروفات" rows={s.recentExpenses} fields={["expense_date","category","description","amount_egp"]} labels={["التاريخ","التصنيف","البيان","القيمة"]}/>
    </section>
    <div className="rounded-2xl border bg-white p-5"><h3 className="font-black">ملخص العلف</h3><p className="mt-2 text-sm text-slate-600">تكلفة العلف التقديرية المسجلة هذا الشهر: <strong>{money(s.feed.estimated_cost_egp)}</strong></p><p className="mt-1 text-xs text-slate-400">تعتمد على سجلات العلف التي تحتوي على تكلفة وحدة؛ وقد لا تشمل كل التكاليف الفعلية.</p></div>
   </>}
  </div>
 </main>
}
function Kpi({icon,label,value,hint}:{icon:React.ReactNode;label:string;value:string;hint:string}){return <div className="rounded-2xl border bg-white p-5"><div className="flex items-center justify-between text-sm text-slate-500">{label}<span className="text-blue-700">{icon}</span></div><p className="mt-3 text-2xl font-black">{value}</p><p className="mt-1 text-xs text-slate-400">{hint}</p></div>}
function Records({title,rows,fields,labels}:{title:string;rows:Row[];fields:string[];labels:string[]}){return <div className="rounded-2xl border bg-white p-5"><h3 className="mb-3 font-black">{title}</h3>{rows.length?<div className="overflow-x-auto"><table className="w-full min-w-[420px] text-right text-xs"><thead><tr className="border-b text-slate-400">{labels.map(x=><th key={x} className="px-2 py-2 font-medium">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={String(r.id)} className="border-b last:border-0">{fields.map((f,i)=><td key={f} className="px-2 py-3">{f.includes("date")?dt(r[f]):f.includes("amount")||f.includes("total")?money(r[f]):r[f]==null?"—":String(r[f])}</td>)}</tr>)}</tbody></table></div>:<p className="text-sm text-slate-400">لا توجد سجلات بعد.</p>}</div>}
