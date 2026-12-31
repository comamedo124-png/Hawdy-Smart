"use client";

import AppNav from "@/components/AppNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Fish, Plus, Pencil, RefreshCw, X } from "lucide-react";

type Farm = { id: string; name: string };
type Pond = { id: string; name: string; species: string | null };
type Cycle = {
  id: string; pond_id: string; pond_name?: string; name: string; species: string;
  stocking_date: string; expected_harvest_date: string | null;
  initial_fish_count: number; initial_avg_weight_g: number | null;
  status: "active" | "completed" | "cancelled"; notes: string | null;
};
type Form = {
  pondId: string; name: string; species: string; stockingDate: string;
  expectedHarvestDate: string; initialFishCount: string; initialAvgWeightG: string;
  status: "active" | "completed" | "cancelled"; notes: string;
};
const emptyForm: Form = {
  pondId: "", name: "", species: "", stockingDate: new Date().toISOString().slice(0, 10),
  expectedHarvestDate: "", initialFishCount: "0", initialAvgWeightG: "",
  status: "active", notes: ""
};
const statusText = { active: "نشطة", completed: "مكتملة", cancelled: "ملغاة" };

async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
    cache: "no-store"
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "تعذر تنفيذ الطلب");
  return result as T;
}

export default function CyclesPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState("");
  const [ponds, setPonds] = useState<Pond[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [form, setForm] = useState<Form>(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (id: string) => {
    if (!id) { setPonds([]); setCycles([]); return; }
    const [pondResult, cycleResult] = await Promise.all([
      api<{data:Pond[]}>(`/api/ponds?farmId=${encodeURIComponent(id)}`),
      api<{data:Cycle[]}>(`/api/cycles?farmId=${encodeURIComponent(id)}`)
    ]);
    setPonds(pondResult.data || []);
    setCycles(cycleResult.data || []);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const result = await api<{data:Farm[]}>("/api/farms");
        if (!alive) return;
        setFarms(result.data || []);
        const first = result.data?.[0]?.id || "";
        setFarmId(first);
        if (first) await load(first);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "تعذر تحميل البيانات");
      } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; };
  }, [load]);

  useEffect(() => {
    if (!farmId || loading) return;
    load(farmId).catch(e => setError(e instanceof Error ? e.message : "تعذر تحديث البيانات"));
  }, [farmId, load, loading]);

  function startNew() {
    setEditing(null);
    setForm({ ...emptyForm, pondId: ponds[0]?.id || "", species: ponds[0]?.species || "" });
    setOpen(true); setError(""); setMessage("");
  }
  function startEdit(cycle: Cycle) {
    setEditing(cycle.id);
    setForm({
      pondId: cycle.pond_id, name: cycle.name, species: cycle.species,
      stockingDate: String(cycle.stocking_date).slice(0,10),
      expectedHarvestDate: cycle.expected_harvest_date ? String(cycle.expected_harvest_date).slice(0,10) : "",
      initialFishCount: String(cycle.initial_fish_count),
      initialAvgWeightG: cycle.initial_avg_weight_g == null ? "" : String(cycle.initial_avg_weight_g),
      status: cycle.status, notes: cycle.notes || ""
    });
    setOpen(true); setError(""); setMessage("");
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!farmId) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const payload = {
        farmId, ...form,
        expectedHarvestDate: form.expectedHarvestDate || null,
        initialFishCount: Number(form.initialFishCount),
        initialAvgWeightG: form.initialAvgWeightG === "" ? null : Number(form.initialAvgWeightG)
      };
      await api("/api/cycles", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(editing ? { ...payload, cycleId: editing } : payload)
      });
      await load(farmId);
      setOpen(false);
      setMessage(editing ? "تم تحديث دورة التربية." : "تم تسجيل دورة التربية في قاعدة البيانات.");
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر حفظ الدورة"); }
    finally { setBusy(false); }
  }

  if (loading) return <main dir="rtl" className="grid min-h-screen place-items-center bg-slate-50 text-slate-600"><RefreshCw className="animate-spin"/> جارٍ تحميل دورات التربية…</main>;

  return (
    <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
      <AppNav />
      <header className="page-header border-b border-slate-100 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-700 text-white"><Fish size={22}/></div><div><h1 className="font-black">دورات التربية</h1><p className="text-xs text-slate-500">متابعة دفعات الأسماك ومواعيد الحصاد</p></div></div>
          <div className="flex items-center gap-2"><Link href="/operations" className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-bold text-blue-800">سجلات التشغيل</Link><Link href="/" className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"><ArrowRight size={16}/> لوحة المزارع</Link></div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
        {error && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {message && <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white p-4">
          <div><h2 className="font-black">سجل دورات التربية</h2><p className="mt-1 text-xs text-slate-500">البيانات المعروضة من قاعدة البيانات وليست بيانات توضيحية.</p></div>
          <div className="flex flex-wrap gap-2">
            {farms.length > 1 && <select value={farmId} onChange={e=>setFarmId(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">{farms.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select>}
            <button onClick={()=>load(farmId).catch(e=>setError(e.message))} className="rounded-xl border border-slate-200 p-2.5"><RefreshCw size={17}/></button>
            <button onClick={startNew} disabled={!ponds.length} className="flex items-center gap-2 rounded-xl bg-blue-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40"><Plus size={16}/> دورة جديدة</button>
          </div>
        </section>
        {!farms.length ? <div className="rounded-2xl border border-dashed bg-white p-10 text-center"><p className="font-bold">لا توجد مزرعة مرتبطة بحسابك.</p><Link href="/" className="mt-3 inline-block text-sm text-blue-800 underline">العودة لإضافة مزرعة</Link></div>
        : !ponds.length ? <div className="rounded-2xl border border-dashed bg-white p-10 text-center"><p className="font-bold">أضف حوضًا أولًا قبل تسجيل دورة التربية.</p><Link href="/" className="mt-3 inline-block text-sm text-blue-800 underline">إدارة الأحواض</Link></div>
        : !cycles.length ? <div className="rounded-2xl border border-dashed bg-white p-10 text-center"><CalendarDays size={34} className="mx-auto text-slate-300"/><p className="mt-3 font-bold">لا توجد دورات تربية مسجلة بعد.</p><button onClick={startNew} className="mt-4 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white">تسجيل أول دورة</button></div>
        : <div className="grid gap-3 md:grid-cols-2">{cycles.map(c=><article key={c.id} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3"><div><h3 className="font-black">{c.name}</h3><p className="mt-1 text-xs text-slate-500">{c.pond_name || ponds.find(p=>p.id===c.pond_id)?.name} · {c.species}</p></div><span className={`rounded-full px-3 py-1 text-xs font-bold ${c.status==="active"?"bg-emerald-50 text-emerald-700":c.status==="completed"?"bg-sky-50 text-sky-700":"bg-slate-100 text-slate-600"}`}>{statusText[c.status]}</span></div>
          <div className="mt-4 grid grid-cols-2 gap-2"><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-400">عدد الزريعة عند البداية</p><p className="mt-1 font-black">{Number(c.initial_fish_count).toLocaleString("ar-EG")} سمكة</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-400">متوسط الوزن الابتدائي</p><p className="mt-1 font-black">{c.initial_avg_weight_g == null ? "—" : Number(c.initial_avg_weight_g).toLocaleString("ar-EG")+" جم"}</p></div></div>
          <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500"><span>بدء الدورة: {String(c.stocking_date).slice(0,10)}</span><span>الحصاد المتوقع: {c.expected_harvest_date ? String(c.expected_harvest_date).slice(0,10) : "غير محدد"}</span></div>
          {c.notes && <p className="mt-3 text-xs leading-5 text-slate-500">{c.notes}</p>}
          <div className="mt-4 flex justify-end border-t pt-3"><button onClick={()=>startEdit(c)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-50"><Pencil size={15}/> تعديل الدورة</button></div>
        </article>)}</div>}
      </div>
      {open && <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/50 p-4"><form onSubmit={save} className="my-5 w-full max-w-xl space-y-3 rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between"><h3 className="font-black">{editing?"تعديل دورة التربية":"تسجيل دورة تربية جديدة"}</h3><button type="button" onClick={()=>setOpen(false)} className="rounded-lg bg-slate-100 p-2"><X size={17}/></button></div>
        <label className="block text-xs font-bold text-slate-600">الحوض</label><select required value={form.pondId} onChange={e=>setForm({...form,pondId:e.target.value})} className="w-full rounded-xl border p-3 text-sm">{ponds.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
        <input required maxLength={120} value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="اسم الدورة (مثال: دورة شتاء 2027)" className="w-full rounded-xl border p-3 text-sm"/>
        <input required maxLength={100} value={form.species} onChange={e=>setForm({...form,species:e.target.value})} placeholder="نوع السمك" className="w-full rounded-xl border p-3 text-sm"/>
        <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs text-slate-500">تاريخ التخزين</label><input required type="date" value={form.stockingDate} onChange={e=>setForm({...form,stockingDate:e.target.value})} className="w-full rounded-xl border p-3 text-sm"/></div><div><label className="mb-1 block text-xs text-slate-500">الحصاد المتوقع</label><input type="date" min={form.stockingDate} value={form.expectedHarvestDate} onChange={e=>setForm({...form,expectedHarvestDate:e.target.value})} className="w-full rounded-xl border p-3 text-sm"/></div></div>
        <div className="grid grid-cols-2 gap-3"><div><label className="mb-1 block text-xs text-slate-500">عدد الزريعة</label><input required type="number" min="0" step="1" value={form.initialFishCount} onChange={e=>setForm({...form,initialFishCount:e.target.value})} className="w-full rounded-xl border p-3 text-sm"/></div><div><label className="mb-1 block text-xs text-slate-500">متوسط الوزن (جم)</label><input type="number" min="0" step="0.01" value={form.initialAvgWeightG} onChange={e=>setForm({...form,initialAvgWeightG:e.target.value})} className="w-full rounded-xl border p-3 text-sm"/></div></div>
        <select value={form.status} onChange={e=>setForm({...form,status:e.target.value as Form["status"]})} className="w-full rounded-xl border p-3 text-sm"><option value="active">نشطة</option><option value="completed">مكتملة</option><option value="cancelled">ملغاة</option></select>
        <textarea rows={3} maxLength={2000} value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="ملاحظات" className="w-full rounded-xl border p-3 text-sm"/>
        <button disabled={busy} className="w-full rounded-xl bg-blue-700 py-3 font-bold text-white disabled:opacity-50">{busy?"جارٍ الحفظ…":"حفظ دورة التربية"}</button>
      </form></div>}
    </main>
  );
}
