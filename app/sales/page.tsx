"use client";

import AppNav from "@/components/AppNav";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CircleDollarSign, RefreshCw, ShoppingCart } from "lucide-react";

type Farm = { id: string; name: string };
type Cycle = { id: string; name: string; pond_name: string; status: string };
type Sale = { id: string; cycle_id: string | null; cycle_name: string | null; pond_name: string | null; sale_date: string; buyer_name: string | null; quantity_kg: number; unit_price_egp: number; total_amount_egp: number; notes: string | null };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "تعذر تنفيذ الطلب");
  return data as T;
}
const fmt = (v: unknown) => Number(v || 0).toLocaleString("ar-EG", { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);

export default function SalesPage() {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState("");
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [rows, setRows] = useState<Sale[]>([]);
  const [cycleId, setCycleId] = useState("");
  const [date, setDate] = useState(today());
  const [buyer, setBuyer] = useState("");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async (id: string) => {
    if (!id) return;
    const [c, s] = await Promise.all([
      api<{ data: Cycle[] }>(`/api/cycles?farmId=${encodeURIComponent(id)}`),
      api<{ data: Sale[] }>(`/api/sales?farmId=${encodeURIComponent(id)}`)
    ]);
    setCycles(c.data || []);
    setRows(s.data || []);
    if (!c.data?.some(x => x.id === cycleId)) setCycleId(c.data?.find(x => x.status !== "cancelled")?.id || "");
  }, [cycleId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await api<{ data: Farm[] }>("/api/farms");
        if (!active) return;
        setFarms(result.data || []);
        const id = result.data?.[0]?.id || "";
        setFarmId(id);
        if (id) {
          const [c, s] = await Promise.all([
            api<{ data: Cycle[] }>(`/api/cycles?farmId=${encodeURIComponent(id)}`),
            api<{ data: Sale[] }>(`/api/sales?farmId=${encodeURIComponent(id)}`)
          ]);
          if (active) {
            setCycles(c.data || []);
            setRows(s.data || []);
            setCycleId(c.data?.find(x => x.status !== "cancelled")?.id || "");
          }
        }
      } catch (e) { if (active) setError(e instanceof Error ? e.message : "تعذر تحميل المبيعات"); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!loading && farmId) load(farmId).catch(e => setError(e.message));
  }, [farmId, loading, load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(""); setSuccess(""); setSaving(true);
    try {
      await api("/api/sales", { method: "POST", body: JSON.stringify({
        farmId, cycleId, saleDate: date, buyerName: buyer, quantityKg: quantity,
        unitPriceEgp: price, notes
      }) });
      setQuantity(""); setPrice(""); setBuyer(""); setNotes("");
      setSuccess("تم تسجيل البيع وربطه بوزن الحصاد المتاح.");
      await load(farmId);
    } catch (e) { setError(e instanceof Error ? e.message : "تعذر تسجيل البيع"); }
    finally { setSaving(false); }
  }

  const total = rows.reduce((sum, row) => sum + Number(row.total_amount_egp || 0), 0);
  const sold = rows.reduce((sum, row) => sum + Number(row.quantity_kg || 0), 0);

  if (loading) return <main dir="rtl" className="grid min-h-screen place-items-center"><RefreshCw className="animate-spin" /> جارٍ تحميل المبيعات…</main>;

  return <main dir="rtl" className="min-h-screen bg-[#f4f8f7] text-slate-800">
    <AppNav />
    <header className="border-b bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
        <div className="flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-700 text-white"><CircleDollarSign /></div>
          <div><h1 className="font-black">المبيعات والإيرادات</h1><p className="text-xs text-slate-500">سجل البيع مرتبط بالحصاد الفعلي للدورة</p></div>
        </div>
        <Link href="/harvest" className="flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-bold"><ArrowRight size={15} /> الحصاد</Link>
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">
      {error && <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
      {success && <div role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</div>}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">عدد عمليات البيع</p><p className="mt-2 text-2xl font-black">{fmt(rows.length)}</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">إجمالي الوزن المباع</p><p className="mt-2 text-2xl font-black">{fmt(sold)} كجم</p></div>
        <div className="rounded-2xl border bg-white p-5"><p className="text-sm text-slate-500">إجمالي الإيرادات المسجلة</p><p className="mt-2 text-2xl font-black">{fmt(total)} جنيه</p></div>
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <div className="mb-4 flex items-center gap-2"><ShoppingCart className="text-emerald-700" /><h2 className="font-black">تسجيل عملية بيع</h2></div>
        {!farms.length ? <p className="text-sm text-slate-500">لا توجد مزرعة مرتبطة بحسابك.</p> : !cycles.length ? <p className="text-sm text-slate-500">أنشئ دورة تربية أولًا.</p> : <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm font-bold">المزرعة<div className="rounded-xl bg-slate-50 p-3 font-normal">{farms.find(f => f.id === farmId)?.name}</div></label>
          <label className="space-y-1 text-sm font-bold">دورة التربية<select required value={cycleId} onChange={e => setCycleId(e.target.value)} className="w-full rounded-xl border p-3 font-normal">{cycles.filter(c => c.status !== "cancelled").map(c => <option key={c.id} value={c.id}>{c.name} — {c.pond_name}</option>)}</select></label>
          <label className="space-y-1 text-sm font-bold">تاريخ البيع<input required type="date" value={date} onChange={e => setDate(e.target.value)} className="w-full rounded-xl border p-3 font-normal" /></label>
          <label className="space-y-1 text-sm font-bold">اسم المشتري (اختياري)<input value={buyer} onChange={e => setBuyer(e.target.value)} maxLength={160} className="w-full rounded-xl border p-3 font-normal" /></label>
          <label className="space-y-1 text-sm font-bold">الكمية المباعة (كجم)<input required type="number" min="0.001" step="0.001" value={quantity} onChange={e => setQuantity(e.target.value)} className="w-full rounded-xl border p-3 font-normal" /></label>
          <label className="space-y-1 text-sm font-bold">سعر الكيلو (جنيه)<input required type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} className="w-full rounded-xl border p-3 font-normal" /></label>
          <label className="space-y-1 text-sm font-bold sm:col-span-2">ملاحظات<textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} className="w-full rounded-xl border p-3 font-normal" /></label>
          <div className="flex items-end"><button disabled={saving || !cycleId} className="w-full rounded-xl bg-emerald-700 px-5 py-3 font-bold text-white disabled:opacity-50">{saving ? "جارٍ الحفظ…" : "حفظ عملية البيع"}</button></div>
        </form>}
        <p className="mt-3 text-xs leading-6 text-slate-500">لا يسمح النظام ببيع كمية أكبر من الوزن الصافي المحصود بعد خصم المستبعد، ويحسب الإيراد تلقائيًا من الكمية × سعر الكيلو.</p>
      </section>
      <section className="overflow-hidden rounded-2xl border bg-white">
        <div className="border-b p-5"><h2 className="font-black">سجل المبيعات</h2></div>
        {!rows.length ? <p className="p-8 text-center text-sm text-slate-500">لا توجد مبيعات مسجلة حتى الآن.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-right text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500"><tr>{["التاريخ","الدورة","المشتري","الكمية","سعر الكيلو","الإجمالي"].map(x => <th key={x} className="px-3 py-3">{x}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="border-t"><td className="px-3 py-3">{new Date(row.sale_date).toLocaleDateString("ar-EG")}</td><td className="px-3 py-3 font-bold">{row.cycle_name || "غير مرتبط بدورة"}<p className="text-xs font-normal text-slate-500">{row.pond_name || ""}</p></td><td className="px-3 py-3">{row.buyer_name || "—"}</td><td className="px-3 py-3">{fmt(row.quantity_kg)} كجم</td><td className="px-3 py-3">{fmt(row.unit_price_egp)} ج</td><td className="px-3 py-3 font-bold">{fmt(row.total_amount_egp)} ج</td></tr>)}</tbody>
        </table></div>}
      </section>
    </div>
  </main>;
}
