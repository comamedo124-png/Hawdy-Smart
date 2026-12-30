"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity, Fish, LogOut, MapPin, Plus, RefreshCw, Waves, Pencil,
  Archive, X, Building2, Ruler, Droplets, AlertCircle, CheckCircle2
} from "lucide-react";

type Farm = { id: string; name: string; location: string | null; area_feddan: number | string | null; role: string };
type Pond = {
  id: string; farm_id: string; name: string; pond_type: string;
  area_m2: number | string | null; water_depth_m: number | string | null;
  species: string | null; status: string; notes?: string | null;
};
type FormState = { name: string; pondType: string; areaM2: string; waterDepthM: string; species: string; notes: string };
const emptyPond: FormState = { name: "", pondType: "ترابي", areaM2: "", waterDepthM: "", species: "بلطي نيلي", notes: "" };
const numberText = (value: number | string | null | undefined) =>
  value === null || value === undefined || value === "" ? "—" : new Intl.NumberFormat("ar-EG").format(Number(value));

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options?.headers || {}) }, cache: "no-store" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الطلب");
  return result as T;
}

export default function Home() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState("");
  const [ponds, setPonds] = useState<Pond[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authMode, setAuthMode] = useState<"setup" | "login">("setup");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [authForm, setAuthForm] = useState({ fullName: "", email: "", password: "", farmName: "", location: "" });
  const [farmForm, setFarmForm] = useState({ name: "", location: "", areaFeddan: "" });
  const [farmModal, setFarmModal] = useState(false);
  const [pondModal, setPondModal] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [pondForm, setPondForm] = useState<FormState>(emptyPond);

  const selectedFarm = useMemo(() => farms.find(f => f.id === farmId) || null, [farms, farmId]);

  const loadFarms = useCallback(async () => {
    const result = await api<{ data: Farm[] }>("/api/farms");
    setFarms(result.data || []);
    setFarmId(current => result.data?.some(f => f.id === current) ? current : result.data?.[0]?.id || "");
    setAuthenticated(true);
  }, []);

  const loadPonds = useCallback(async (id: string) => {
    if (!id) { setPonds([]); return; }
    const result = await api<{ data: Pond[] }>(`/api/ponds?farmId=${encodeURIComponent(id)}`);
    setPonds(result.data || []);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try { await loadFarms(); }
      catch (e) {
        if (active) {
          setAuthenticated(false);
          setError(e instanceof Error && e.message.includes("يلزم تسجيل الدخول") ? "" : (e instanceof Error ? e.message : "تعذر الاتصال"));
        }
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [loadFarms]);

  useEffect(() => {
    if (!authenticated || !farmId) { setPonds([]); return; }
    loadPonds(farmId).catch(e => setError(e instanceof Error ? e.message : "تعذر تحميل الأحواض"));
  }, [authenticated, farmId, loadPonds]);

  async function authenticate(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      if (authMode === "setup") {
        await api("/api/setup", { method: "POST", body: JSON.stringify(authForm) });
      } else {
        await api("/api/login", { method: "POST", body: JSON.stringify({ email: authForm.email, password: authForm.password }) });
      }
      await loadFarms();
      setMessage(authMode === "setup" ? "تم إنشاء حساب المالك والمزرعة وتسجيل الدخول." : "تم تسجيل الدخول بنجاح.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تسجيل الدخول"); }
    finally { setBusy(false); }
  }

  async function createFarm(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api("/api/farms", { method: "POST", body: JSON.stringify(farmForm) });
      await loadFarms(); setFarmModal(false); setFarmForm({ name: "", location: "", areaFeddan: "" });
      setMessage("تم حفظ المزرعة وربطها بحسابك.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ المزرعة"); }
    finally { setBusy(false); }
  }

  function openNewPond() { setEditing(null); setPondForm(emptyPond); setPondModal(true); }
  function openEditPond(pond: Pond) {
    setEditing(pond.id);
    setPondForm({ name: pond.name, pondType: pond.pond_type, areaM2: pond.area_m2 == null ? "" : String(pond.area_m2), waterDepthM: pond.water_depth_m == null ? "" : String(pond.water_depth_m), species: pond.species || "", notes: pond.notes || "" });
    setPondModal(true);
  }

  async function savePond(event: React.FormEvent) {
    event.preventDefault(); if (!farmId) return;
    setBusy(true); setError("");
    try {
      const payload = { farmId, ...pondForm };
      await api("/api/ponds", { method: editing ? "PATCH" : "POST", body: JSON.stringify(editing ? { ...payload, pondId: editing } : payload) });
      await loadPonds(farmId); setPondModal(false); setPondForm(emptyPond); setEditing(null);
      setMessage(editing ? "تم تحديث بيانات الحوض." : "تم حفظ الحوض في قاعدة البيانات.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ الحوض"); }
    finally { setBusy(false); }
  }

  async function archivePond(id: string) {
    if (!farmId || !window.confirm("سيتم إيقاف الحوض وإخفاؤه من القائمة دون حذف سجلاته. هل تريد المتابعة؟")) return;
    setBusy(true); setError("");
    try {
      await api(`/api/ponds?farmId=${encodeURIComponent(farmId)}&pondId=${encodeURIComponent(id)}`, { method: "DELETE" });
      await loadPonds(farmId); setMessage("تمت أرشفة الحوض مع الاحتفاظ بسجلاته.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذرت أرشفة الحوض"); }
    finally { setBusy(false); }
  }

  async function logout() {
    setBusy(true);
    try { await api("/api/logout", { method: "POST" }); setAuthenticated(false); setFarms([]); setPonds([]); setFarmId(""); setAuthMode("login"); }
    catch (e) { setError(e instanceof Error ? e.message : "تعذر تسجيل الخروج"); }
    finally { setBusy(false); }
  }

  if (loading) return <main dir="rtl" className="grid min-h-screen place-items-center bg-slate-50 text-slate-600"><div className="flex items-center gap-3"><RefreshCw className="animate-spin" size={20}/> جارٍ التحقق من الجلسة وتحميل بيانات المزارع…</div></main>;

  if (!authenticated) return (
    <main dir="rtl" className="min-h-screen bg-[#f3f8f6] px-4 py-10">
      <div className="mx-auto max-w-lg rounded-3xl border border-slate-100 bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6 flex items-center gap-3"><div className="grid h-12 w-12 place-items-center rounded-2xl bg-teal-700 text-white"><Fish size={25}/></div><div><h1 className="text-xl font-black text-slate-900">حوضي الذكي</h1><p className="text-xs text-slate-500">إدارة المزارع السمكية</p></div></div>
        <h2 className="text-lg font-extrabold text-slate-900">{authMode === "setup" ? "إنشاء حساب المالك الأول" : "تسجيل الدخول"}</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500">{authMode === "setup" ? "هذه الخطوة تنشئ حساب المالك ومزرعته الأولى عند تهيئة النظام فقط. لن يتم إنشاء أي بيانات إلا بعد إرسال النموذج." : "سجّل الدخول للوصول إلى المزارع والأحواض المرتبطة بحسابك."}</p>
        <div className="my-5 flex rounded-xl bg-slate-100 p-1"><button type="button" onClick={()=>{setAuthMode("setup");setError("");}} className={`flex-1 rounded-lg py-2 text-sm font-bold ${authMode==="setup"?"bg-white text-teal-800 shadow-sm":"text-slate-500"}`}>الإعداد الأول</button><button type="button" onClick={()=>{setAuthMode("login");setError("");}} className={`flex-1 rounded-lg py-2 text-sm font-bold ${authMode==="login"?"bg-white text-teal-800 shadow-sm":"text-slate-500"}`}>دخول</button></div>
        <form onSubmit={authenticate} className="space-y-3">
          {authMode === "setup" && <><input required maxLength={120} value={authForm.fullName} onChange={e=>setAuthForm({...authForm,fullName:e.target.value})} placeholder="الاسم الكامل" className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-teal-600"/><input required maxLength={160} value={authForm.farmName} onChange={e=>setAuthForm({...authForm,farmName:e.target.value})} placeholder="اسم المزرعة الأولى" className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-teal-600"/><input maxLength={200} value={authForm.location} onChange={e=>setAuthForm({...authForm,location:e.target.value})} placeholder="موقع المزرعة (اختياري)" className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-teal-600"/></>}
          <input required type="email" value={authForm.email} onChange={e=>setAuthForm({...authForm,email:e.target.value})} placeholder="البريد الإلكتروني" className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-teal-600"/>
          <input required minLength={authMode==="setup"?12:1} type="password" value={authForm.password} onChange={e=>setAuthForm({...authForm,password:e.target.value})} placeholder={authMode==="setup"?"كلمة المرور (12 حرفًا على الأقل)":"كلمة المرور"} className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-teal-600"/>
          {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          <button disabled={busy} className="w-full rounded-xl bg-teal-700 py-3.5 text-sm font-extrabold text-white disabled:opacity-60">{busy?"جارٍ التنفيذ…":authMode==="setup"?"إنشاء الحساب والمزرعة":"دخول إلى المنصة"}</button>
        </form>
        <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">لا توجد بيانات تجريبية. ستظهر المزارع والأحواض بعد تسجيل الدخول وجلبها من قاعدة البيانات.</p>
      </div>
    </main>
  );

  return (
    <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
      <header className="border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-800 text-white"><Fish size={23}/></div><div><h1 className="font-black">حوضي الذكي</h1><p className="text-[11px] text-slate-500">لوحة إدارة المزارع السمكية</p><a href="/cycles" className="mt-2 inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-800 hover:bg-teal-100">دورات التربية ←</a><a href="/operations" className="mt-2 mr-2 inline-flex items-center gap-1 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-100">سجلات التشغيل ←</a><a href="/insights" className="mt-2 mr-2 inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100">التحليلات والمؤشرات ←</a><a href="/resources" className="mt-2 mr-2 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100">المخزون والحسابات ←</a><a href="/harvest" className="mt-2 mr-2 inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-800 hover:bg-teal-100">الحصاد والإنتاج ←</a><a href="/reports/cycles" className="mt-2 mr-2 inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2.5 py-1.5 text-[11px] font-bold text-violet-800 hover:bg-violet-100">تقارير دورات التربية ←</a></div></div>
          <div className="flex items-center gap-2"><button onClick={()=>loadFarms().then(()=>farmId&&loadPonds(farmId)).catch(e=>setError(e.message))} className="rounded-xl border border-slate-200 p-2.5 text-slate-600" title="تحديث"><RefreshCw size={17}/></button><button disabled={busy} onClick={logout} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-600"><LogOut size={16}/> خروج</button></div>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700"><AlertCircle size={18} className="mt-0.5 shrink-0"/>{error}<button onClick={()=>setError("")} className="mr-auto"><X size={16}/></button></div>}
        {message && <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={17}/>{message}<button onClick={()=>setMessage("")} className="mr-auto"><X size={16}/></button></div>}
        <section className="rounded-3xl bg-gradient-to-l from-[#103f3b] via-[#0b6c5d] to-[#159b80] p-6 text-white shadow-lg sm:p-8">
          <p className="text-xs font-bold text-teal-100">مساحة العمل الحالية</p>
          <h2 className="mt-2 text-2xl font-black sm:text-3xl">{selectedFarm?.name || "لا توجد مزرعة محددة"}</h2>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-teal-50">{selectedFarm?.location && <span className="flex items-center gap-1"><MapPin size={14}/>{selectedFarm.location}</span>}{selectedFarm?.area_feddan != null && <span className="flex items-center gap-1"><Ruler size={14}/>{numberText(selectedFarm.area_feddan)} فدان</span>}<span>الدور: {selectedFarm?.role || "—"}</span></div>
        </section>
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-5"><div className="flex items-center justify-between text-sm text-slate-500">المزارع المرتبطة <Building2 className="text-teal-700"/></div><p className="mt-3 text-3xl font-black">{farms.length}</p><p className="mt-1 text-xs text-slate-400">من عضويات حسابك</p></div>
          <div className="rounded-2xl border border-slate-100 bg-white p-5"><div className="flex items-center justify-between text-sm text-slate-500">الأحواض النشطة <Waves className="text-teal-700"/></div><p className="mt-3 text-3xl font-black">{ponds.length}</p><p className="mt-1 text-xs text-slate-400">من قاعدة البيانات</p></div>
          <div className="rounded-2xl border border-slate-100 bg-white p-5"><div className="flex items-center justify-between text-sm text-slate-500">حالة الاتصال <Activity className="text-emerald-700"/></div><p className="mt-3 text-xl font-black text-emerald-700">متصل</p><p className="mt-1 text-xs text-slate-400">تم تحميل البيانات من واجهة الخادم</p></div>
        </section>
        <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-black">المزارع والأحواض</h3><p className="mt-1 text-xs text-slate-400">كل ما يظهر هنا يُقرأ ويُحفظ في قاعدة البيانات الفعلية.</p></div><div className="flex flex-wrap gap-2">{farms.length>1 && <select value={farmId} onChange={e=>setFarmId(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}<button onClick={()=>setFarmModal(true)} className="flex items-center gap-2 rounded-xl border border-teal-700 px-3 py-2 text-xs font-bold text-teal-800"><Plus size={15}/> مزرعة</button><button disabled={!farmId} onClick={openNewPond} className="flex items-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Plus size={15}/> حوض جديد</button></div></div>
          {!farms.length ? <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center"><Building2 size={32} className="mx-auto text-slate-300"/><h4 className="mt-3 font-extrabold">لا توجد مزارع مرتبطة بحسابك</h4><p className="mt-1 text-sm text-slate-500">لم يتم إنشاء أي مزرعة تلقائيًا. استخدم زر «مزرعة» لإضافة مزرعتك.</p></div> : !ponds.length ? <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center"><Waves size={32} className="mx-auto text-slate-300"/><h4 className="mt-3 font-extrabold">لا توجد أحواض مسجلة في هذه المزرعة</h4><p className="mt-1 text-sm text-slate-500">أضف أول حوض لتبدأ تسجيل بياناته الفعلية.</p><button onClick={openNewPond} className="mt-4 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white">إضافة أول حوض</button></div> : <div className="grid gap-3 lg:grid-cols-2">{ponds.map(pond=><article key={pond.id} className="rounded-2xl border border-slate-100 p-4 transition hover:border-teal-200"><div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-800"><Waves size={20}/></div><div><h4 className="font-extrabold">{pond.name}</h4><p className="mt-1 text-xs text-slate-500">{pond.species || "لم يحدد النوع"} · {pond.pond_type}</p></div></div><span className={`rounded-full px-3 py-1 text-[10px] font-bold ${pond.status==="active"?"bg-emerald-50 text-emerald-700":"bg-slate-100 text-slate-600"}`}>{pond.status==="active"?"نشط":pond.status}</span></div><div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-400">المساحة</p><p className="mt-1 text-sm font-bold">{numberText(pond.area_m2)} م²</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] text-slate-400">عمق المياه</p><p className="mt-1 text-sm font-bold">{numberText(pond.water_depth_m)} م</p></div></div>{pond.notes && <p className="mt-3 text-xs leading-5 text-slate-500">{pond.notes}</p>}<div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-3"><button onClick={()=>openEditPond(pond)} className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50"><Pencil size={14}/> تعديل</button><button onClick={()=>archivePond(pond.id)} className="flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"><Archive size={14}/> أرشفة</button></div></article>)}</div>}
        </section>
        <p className="pb-5 text-center text-[11px] text-slate-400">حوضي الذكي · لا تُعرض أرقام تشغيلية تجريبية على أنها بيانات حقيقية.</p>
      </div>

      {pondModal && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={savePond} className="my-6 w-full max-w-lg space-y-3 rounded-3xl bg-white p-5 shadow-2xl sm:p-6"><div className="mb-2 flex items-center justify-between"><h3 className="font-black">{editing?"تعديل بيانات الحوض":"إضافة حوض جديد"}</h3><button type="button" onClick={()=>setPondModal(false)} className="rounded-lg bg-slate-100 p-2"><X size={17}/></button></div><input required maxLength={120} value={pondForm.name} onChange={e=>setPondForm({...pondForm,name:e.target.value})} placeholder="اسم الحوض" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><div className="grid grid-cols-2 gap-3"><select value={pondForm.pondType} onChange={e=>setPondForm({...pondForm,pondType:e.target.value})} className="w-full rounded-xl border border-slate-200 p-3 text-sm"><option>ترابي</option><option>أسمنتي</option><option>مبطن</option><option>تنكات</option><option>نظام مغلق</option></select><input value={pondForm.species} onChange={e=>setPondForm({...pondForm,species:e.target.value})} placeholder="نوع السمك" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></div><div className="grid grid-cols-2 gap-3"><input type="number" min="0.01" step="0.01" value={pondForm.areaM2} onChange={e=>setPondForm({...pondForm,areaM2:e.target.value})} placeholder="المساحة م²" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><input type="number" min="0.01" step="0.01" value={pondForm.waterDepthM} onChange={e=>setPondForm({...pondForm,waterDepthM:e.target.value})} placeholder="عمق المياه م" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/></div><textarea value={pondForm.notes} onChange={e=>setPondForm({...pondForm,notes:e.target.value})} placeholder="ملاحظات (اختياري)" rows={3} className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><button disabled={busy} className="w-full rounded-xl bg-teal-700 py-3 font-bold text-white disabled:opacity-50">{busy?"جارٍ الحفظ…":"حفظ في قاعدة البيانات"}</button></form></div>}

      {farmModal && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4"><form onSubmit={createFarm} className="w-full max-w-md space-y-3 rounded-3xl bg-white p-5 shadow-2xl"><div className="flex items-center justify-between"><h3 className="font-black">إضافة مزرعة</h3><button type="button" onClick={()=>setFarmModal(false)} className="rounded-lg bg-slate-100 p-2"><X size={17}/></button></div><input required maxLength={160} value={farmForm.name} onChange={e=>setFarmForm({...farmForm,name:e.target.value})} placeholder="اسم المزرعة" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><input maxLength={200} value={farmForm.location} onChange={e=>setFarmForm({...farmForm,location:e.target.value})} placeholder="الموقع (اختياري)" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><input type="number" min="0" step="0.01" value={farmForm.areaFeddan} onChange={e=>setFarmForm({...farmForm,areaFeddan:e.target.value})} placeholder="المساحة بالفدان (اختياري)" className="w-full rounded-xl border border-slate-200 p-3 text-sm"/><button disabled={busy} className="w-full rounded-xl bg-teal-700 py-3 font-bold text-white disabled:opacity-50">{busy?"جارٍ الحفظ…":"حفظ المزرعة"}</button></form></div>}
    </main>
  );
}
