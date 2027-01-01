"use client";

import AppNav from "@/components/AppNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Droplets, Fish, RefreshCw, Wheat } from "lucide-react";

type Farm={id:string;name:string};
type Pond={id:string;name:string};
type Cycle={id:string;name:string;pond_id:string;pond_name?:string;status:string};
type Data={feed:any[];water:any[];mortality:any[]};
type Kind="feed"|"water"|"mortality";
const empty={cycleId:"",pondId:"",feedName:"",quantityKg:"",feedPercentage:"",unitCostEgp:"",temperatureC:"",dissolvedOxygenMgL:"",ph:"",ammoniaMgL:"",nitriteMgL:"",salinityPpt:"",ecMsCm:"",turbidityNtu:"",measuredAt:"",fishCount:"",weighedFishCount:"",weighedWeightKg:"",suspectedCause:"",measuredBy:"",notes:""};
async function api<T>(url:string,options?:RequestInit):Promise<T>{
 const res=await fetch(url,{...options,headers:{"Content-Type":"application/json",...(options?.headers||{})},cache:"no-store"});
 const body=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(body.error||"تعذر تنفيذ الطلب");
 return body as T;
}
const fmt=(v:any,unit="")=>v==null||v===""?"—":String(v)+unit;
const date=(v:any)=>v?new Date(v).toLocaleString("ar-EG"):"—";

export default function OperationsPage(){
 const [farms,setFarms]=useState<Farm[]>([]);
 const [farmId,setFarmId]=useState("");
 const [ponds,setPonds]=useState<Pond[]>([]);
 const [cycles,setCycles]=useState<Cycle[]>([]);
 const [data,setData]=useState<Data>({feed:[],water:[],mortality:[]});
 const [kind,setKind]=useState<Kind>("feed");
 const [form,setForm]=useState({...empty});
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [pendingWater,setPendingWater]=useState<any[]>([]);
 const activeCycles=cycles.filter(c=>c.status==="active");
 const refresh=useCallback(async(id:string)=>{
  if(!id)return;
  const [p,c,o]=await Promise.all([
   api<{data:Pond[]}>(`/api/ponds?farmId=${encodeURIComponent(id)}`),
   api<{data:Cycle[]}>(`/api/cycles?farmId=${encodeURIComponent(id)}`),
   api<{data:Data}>(`/api/operations?farmId=${encodeURIComponent(id)}`)
  ]);
  setPonds(p.data||[]);setCycles(c.data||[]);setData(o.data||{feed:[],water:[],mortality:[]});localStorage.setItem("hawdy-ponds-cache",JSON.stringify(p.data||[]));localStorage.setItem("hawdy-cycles-cache",JSON.stringify(c.data||[]));
 },[]);
 useEffect(()=>{let alive=true;try{const saved=JSON.parse(localStorage.getItem("hawdy-water-pending")||"[]");if(Array.isArray(saved))setPendingWater(saved);}catch{};(async()=>{try{
  const f=await api<{data:Farm[]}>("/api/farms");if(!alive)return;
  setFarms(f.data||[]);localStorage.setItem("hawdy-farms-cache",JSON.stringify(f.data||[]));const first=f.data?.[0]?.id||"";setFarmId(first);
  if(first)await refresh(first);
 }catch(e){if(alive){try{const cf=JSON.parse(localStorage.getItem("hawdy-farms-cache")||"[]");const cp=JSON.parse(localStorage.getItem("hawdy-ponds-cache")||"[]");const cc=JSON.parse(localStorage.getItem("hawdy-cycles-cache")||"[]");if(cf.length){setFarms(cf);setFarmId(cf[0].id);setPonds(cp);setCycles(cc);setKind("water");setNotice("وضع التسجيل دون اتصال جاهز. اختر الحوض وسجّل القراءة؛ ستتم المزامنة عند عودة الإنترنت.");setError("");}else setError("افتح صفحة سجلات التشغيل مرة واحدة مع الإنترنت قبل استخدامها دون اتصال.");}catch{setError(e instanceof Error?e.message:"تعذر تحميل البيانات")}}}
 finally{if(alive)setLoading(false)}})();return()=>{alive=false}},[refresh]);
 useEffect(()=>{if(!loading&&farmId&&navigator.onLine)refresh(farmId).catch(e=>setError(e.message))},[farmId,loading,refresh]);
 useEffect(()=>{if(!farmId)return;const sync=async()=>{if(!navigator.onLine)return;let q:any[]=[];try{q=JSON.parse(localStorage.getItem("hawdy-water-pending")||"[]")}catch{}if(!q.length)return;const left=[];for(const item of q){try{await api("/api/operations",{method:"POST",body:JSON.stringify(item)});}catch{left.push(item);}}localStorage.setItem("hawdy-water-pending",JSON.stringify(left));setPendingWater(left);if(left.length<q.length){setNotice(`تمت مزامنة ${q.length-left.length} قراءة مياه محفوظة دون اتصال.`);await refresh(farmId);}};window.addEventListener("online",sync);if(navigator.onLine)sync();return()=>window.removeEventListener("online",sync)},[farmId,refresh]);
 function switchKind(k:Kind){setKind(k);setForm({...empty,pondId:ponds[0]?.id||"",cycleId:activeCycles[0]?.id||""});setError("");setNotice("")}
 async function save(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");setNotice("");
  const optionalNumbers=["feedPercentage","unitCostEgp","temperatureC","dissolvedOxygenMgL","ph","ammoniaMgL","nitriteMgL","salinityPpt","ecMsCm","turbidityNtu"];
  const payload:any={...form,farmId,type:kind};
  payload.measuredAt=form.measuredAt?new Date(form.measuredAt).toISOString():null;
  for(const key of optionalNumbers)payload[key]=form[key as keyof typeof form]===""?null:Number(form[key as keyof typeof form]);
  if(kind==="feed")payload.quantityKg=Number(form.quantityKg);
  if(kind==="mortality"){payload.fishCount=Number(form.fishCount);payload.weighedFishCount=form.weighedFishCount===""?null:Number(form.weighedFishCount);payload.weighedWeightKg=form.weighedWeightKg===""?null:Number(form.weighedWeightKg);}
  try{
   if(kind==="water"&&!navigator.onLine){const next=[...pendingWater,payload];localStorage.setItem("hawdy-water-pending",JSON.stringify(next));setPendingWater(next);setNotice("تم حفظ القراءة على هذا الهاتف دون إنترنت. ستُرسل تلقائيًا عند عودة الاتصال.");}
   else {
    // Once the POST succeeds, never enqueue the same payload just because a
    // subsequent refresh failed; that would create a duplicate on next sync.
    await api("/api/operations",{method:"POST",body:JSON.stringify(payload)});
    try {
     await refresh(farmId);
     setNotice("تم حفظ السجل وتحديث البيانات من قاعدة البيانات.");
    } catch {
     setNotice("تم حفظ السجل بنجاح في قاعدة البيانات، لكن تعذر تحديث القائمة الآن. اضغط تحديث للمحاولة مرة أخرى.");
    }
   }
   setForm({...empty,pondId:ponds[0]?.id||"",cycleId:activeCycles[0]?.id||""});
  }catch(err){if(kind==="water"&&(err instanceof TypeError||!navigator.onLine)){const next=[...pendingWater,payload];localStorage.setItem("hawdy-water-pending",JSON.stringify(next));setPendingWater(next);setNotice("تعذر الاتصال بالخادم؛ تم الاحتفاظ بالقراءة على الهاتف وستتم مزامنتها عند عودة الاتصال.");setForm({...empty,pondId:ponds[0]?.id||"",cycleId:activeCycles[0]?.id||""});}else setError(err instanceof Error?err.message:"تعذر حفظ السجل")}
  finally{setBusy(false)}
 }
 if(loading)return <main dir="rtl" className="grid min-h-screen place-items-center bg-slate-50"><RefreshCw className="animate-spin"/> جارٍ تحميل سجلات التشغيل…</main>;
 const tabs:[Kind,string,string][]=[["feed","تسجيل الأعلاف","سجل كميات العلف"],["water","جودة المياه","القراءات والتحاليل"],["mortality","النفوق","متابعة الفاقد"]];
 return <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
      <AppNav />
  <header className="page-header border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
   <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-700 text-white"><Fish/></div><div><h1 className="font-black">سجلات التشغيل</h1><p className="text-xs text-slate-500">الأعلاف · جودة المياه · النفوق</p></div></div>
   <Link href="/" className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-bold"><ArrowRight size={16}/> لوحة المزرعة</Link>
  </div></header>
  <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
   {error&&<div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
   {notice&&<div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
   {pendingWater.length>0&&<div role="status" aria-live="polite" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
    <span>لديك {pendingWater.length} قراءة مياه محفوظة على هذا الهاتف ولم تصل إلى قاعدة البيانات بعد.</span>
    <span className="font-bold">{typeof navigator!=="undefined"&&navigator.onLine?"جارٍ انتظار المزامنة":"أنت دون اتصال"}</span>
   </div>}
   <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4">
    <div><h2 className="font-black">سجلات المزرعة</h2><p className="mt-1 text-xs text-slate-500">سجّل قراءة كل حوض على حدة بنفس جهاز القياس المتنقل؛ لا يلزم ربط أي حساس بالنظام.</p></div>
    <div className="flex gap-2">{farms.length>1&&<select value={farmId} onChange={e=>setFarmId(e.target.value)} className="rounded-xl border px-3 py-2 text-sm">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}
     <button onClick={()=>refresh(farmId).catch(e=>setError(e.message))} className="rounded-xl border p-2.5"><RefreshCw size={17}/></button></div>
   </div>
   {!farms.length?<div className="rounded-2xl border border-dashed bg-white p-10 text-center">لا توجد مزرعة مرتبطة بحسابك.</div>:<>
    <div className="grid gap-3 sm:grid-cols-3">{tabs.map(([k,label,desc])=><button key={k} onClick={()=>switchKind(k)} className={`rounded-2xl border p-4 text-right transition ${kind===k?"border-teal-600 bg-blue-50":"border-slate-100 bg-white"}`}><div className="flex items-center gap-2 font-black">{k==="feed"?<Wheat size={18}/>:k==="water"?<Droplets size={18}/>:<Fish size={18}/>} {label}</div><p className="mt-1 text-xs text-slate-500">{desc}</p></button>)}</div>
    <section className="rounded-2xl border bg-white p-5">
     <h3 className="mb-4 font-black">{tabs.find(t=>t[0]===kind)?.[1]}</h3>
     <form onSubmit={save} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {kind==="feed"&&<>
       <select required value={form.cycleId} onChange={e=>setForm({...form,cycleId:e.target.value})} className="rounded-xl border p-3 text-sm"><option value="">اختر دورة نشطة</option>{activeCycles.map(c=><option key={c.id} value={c.id}>{c.name} – {c.pond_name||ponds.find(p=>p.id===c.pond_id)?.name}</option>)}</select>
       <input required maxLength={120} placeholder="نوع / اسم العلف" value={form.feedName} onChange={e=>setForm({...form,feedName:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input required type="number" min="0.001" step="0.001" placeholder="الكمية بالكيلو" value={form.quantityKg} onChange={e=>setForm({...form,quantityKg:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" max="100" step="0.01" placeholder="نسبة البروتين % (اختياري)" value={form.feedPercentage} onChange={e=>setForm({...form,feedPercentage:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.01" placeholder="تكلفة الكيلو بالجنيه (اختياري)" value={form.unitCostEgp} onChange={e=>setForm({...form,unitCostEgp:e.target.value})} className="rounded-xl border p-3 text-sm"/>
      </>}
      {kind==="water"&&<>
       <select required value={form.pondId} onChange={e=>setForm({...form,pondId:e.target.value})} className="rounded-xl border p-3 text-sm"><option value="">اختر الحوض</option>{ponds.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
       <input type="number" step="0.01" placeholder="درجة الحرارة °C" value={form.temperatureC} onChange={e=>setForm({...form,temperatureC:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.01" placeholder="الأكسجين الذائب mg/L" value={form.dissolvedOxygenMgL} onChange={e=>setForm({...form,dissolvedOxygenMgL:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" max="14" step="0.01" placeholder="الرقم الهيدروجيني pH" value={form.ph} onChange={e=>setForm({...form,ph:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.0001" placeholder="الأمونيا mg/L" value={form.ammoniaMgL} onChange={e=>setForm({...form,ammoniaMgL:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.0001" placeholder="النتريت mg/L" value={form.nitriteMgL} onChange={e=>setForm({...form,nitriteMgL:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.001" placeholder="الملوحة ppt (اختياري)" value={form.salinityPpt} onChange={e=>setForm({...form,salinityPpt:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.001" placeholder="EC التوصيل الكهربائي mS/cm" value={form.ecMsCm} onChange={e=>setForm({...form,ecMsCm:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="0" step="0.1" placeholder="العكارة NTU (اختياري)" value={form.turbidityNtu} onChange={e=>setForm({...form,turbidityNtu:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="datetime-local" value={form.measuredAt} onChange={e=>setForm({...form,measuredAt:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <p className="text-xs leading-6 text-slate-500 sm:col-span-2">جهاز قياس متنقل واحد يخدم الحوضين: اختر الحوض، أدخل قراءاته، احفظ، ثم انقل الجهاز للحوض الآخر وسجّل قراءة مستقلة. وقت القياس قابل للتعديل.</p>
       <input maxLength={120} placeholder="اسم القائم بالقياس" value={form.measuredBy} onChange={e=>setForm({...form,measuredBy:e.target.value})} className="rounded-xl border p-3 text-sm"/>
      </>}
      {kind==="mortality"&&<>
       <select required value={form.cycleId} onChange={e=>setForm({...form,cycleId:e.target.value})} className="rounded-xl border p-3 text-sm"><option value="">اختر دورة نشطة</option>{activeCycles.map(c=><option key={c.id} value={c.id}>{c.name} – {c.pond_name||ponds.find(p=>p.id===c.pond_id)?.name}</option>)}</select>
       <input required type="number" min="1" step="1" placeholder="عدد الأسماك النافقة" value={form.fishCount} onChange={e=>setForm({...form,fishCount:e.target.value})} className="rounded-xl border p-3 text-sm"/>
       <input type="number" min="1" step="1" max={form.fishCount||undefined} placeholder="عدد الأسماك التي تم وزنها (اختياري)" value={form.weighedFishCount} onChange={e=>setForm({...form,weighedFishCount:e.target.value})} className="rounded-xl border p-3 text-sm"/><input type="number" min="0.001" step="0.001" placeholder="وزن العينة الإجمالي بالكيلو (اختياري)" value={form.weighedWeightKg} onChange={e=>setForm({...form,weighedWeightKg:e.target.value})} className="rounded-xl border p-3 text-sm"/><p className="text-xs leading-6 text-slate-500 sm:col-span-2">يمكنك ترك حقول الوزن فارغة. عند إدخالها، اكتب عدد الأسماك التي وزنتها ووزنها الإجمالي؛ سيُقدّر وزن النفوق الكلي من متوسط وزن العينة.</p><input maxLength={200} placeholder="سبب محتمل (اختياري)" value={form.suspectedCause} onChange={e=>setForm({...form,suspectedCause:e.target.value})} className="rounded-xl border p-3 text-sm"/>
      </>}
      <textarea rows={2} maxLength={1500} placeholder="ملاحظات" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} className="rounded-xl border p-3 text-sm sm:col-span-2"/>
      <button disabled={busy||(kind!=="water"&&!activeCycles.length)||(kind==="water"&&!ponds.length)} className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-black text-white disabled:opacity-50">{busy?"جارٍ الحفظ…":"حفظ السجل"}</button>
     </form>
    </section>
    <section className="grid gap-4 lg:grid-cols-3">
     <article className="rounded-2xl border bg-white p-4"><h3 className="mb-3 font-black">آخر سجلات الأعلاف</h3>{data.feed.length?data.feed.slice(0,12).map(x=><div key={x.id} className="border-b py-3 last:border-0"><div className="flex justify-between gap-2 text-sm font-bold"><span>{x.feed_name}</span><span>{fmt(x.quantity_kg," كجم")}</span></div><p className="mt-1 text-xs text-slate-500">{x.pond_name} · {x.cycle_name}</p><p className="mt-1 text-[11px] text-slate-400">{date(x.fed_at)}</p></div>):<p className="text-sm text-slate-400">لا توجد سجلات أعلاف.</p>}</article>
     <article className="rounded-2xl border bg-white p-4"><h3 className="mb-3 font-black">آخر قياسات المياه</h3>{data.water.length?data.water.slice(0,12).map(x=><div key={x.id} className="border-b py-3 last:border-0"><p className="text-sm font-bold">{x.pond_name}</p><p className="mt-1 text-xs text-slate-600">حرارة {fmt(x.temperature_c,"°")} · أكسجين {fmt(x.dissolved_oxygen_mg_l)} · pH {fmt(x.ph)}</p><p className="mt-1 text-xs text-slate-500">EC {fmt(x.ec_ms_cm," mS/cm")} · عكارة {fmt(x.turbidity_ntu," NTU")}</p><p className="mt-1 text-xs text-slate-500">أمونيا {fmt(x.ammonia_mg_l)} · نتريت {fmt(x.nitrite_mg_l)}</p><p className="mt-1 text-[11px] text-slate-400">{date(x.measured_at)}</p></div>):<p className="text-sm text-slate-400">لا توجد قياسات مياه.</p>}</article>
     <article className="rounded-2xl border bg-white p-4"><h3 className="mb-3 font-black">آخر سجلات النفوق</h3>{data.mortality.length?data.mortality.slice(0,12).map(x=><div key={x.id} className="border-b py-3 last:border-0"><div className="flex justify-between gap-2 text-sm font-bold"><span>{x.cycle_name}</span><span>{fmt(x.fish_count," سمكة")}</span></div><p className="mt-1 text-xs text-slate-500">{x.pond_name} · {x.suspected_cause||"لم يحدد السبب"}</p><p className="mt-1 text-xs text-slate-500">{x.weighed_fish_count?"وزن "+x.weighed_fish_count+" سمكة: "+fmt(x.weighed_weight_kg," كجم"):"لم يُسجل وزن النفوق"}</p><p className="mt-1 text-[11px] text-slate-400">{date(x.occurred_at)}</p></div>):<p className="text-sm text-slate-400">لا توجد سجلات نفوق.</p>}</article>
    </section>
   </>}
  </div>
 </main>
}
