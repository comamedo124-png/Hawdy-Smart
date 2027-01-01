"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, X, Minus, Send, LoaderCircle, Sparkles, MessageCircle } from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
type OperationKind = "feed" | "water" | "mortality" | "growth_sample";
type ProposedAction = { type: "pond" | "cycle" | "feed" | "water" | "mortality" | "growth_sample"; payload: Record<string, unknown> };
const STORAGE_KEY = "hawdy-assistant-chat-v1";

export default function AssistantChat() {
  const [open, setOpen] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [ready, setReady] = useState(false);
  const [farmId, setFarmId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: "أهلًا بيك! أنا خبير مزرعتك السمكية وشريكك في التخطيط والتشغيل. هنشتغل سوا من تجهيز الأحواض واختيار الزريعة لحد التغذية ومتابعة النمو والحصاد وحساب التكاليف. اسألني عن أي خطوة، وهنمشي واحدة واحدة." }
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [includeFarmData, setIncludeFarmData] = useState(false);
  const [proposedAction, setProposedAction] = useState<ProposedAction | null>(null);
  const [proposalSaving, setProposalSaving] = useState(false);
  const [error, setError] = useState("");
  const [operationKind, setOperationKind] = useState<OperationKind | "">("");
  const [ponds, setPonds] = useState<{id:string;name:string}[]>([]);
  const [cycles, setCycles] = useState<{id:string;name:string}[]>([]);
  const [draft, setDraft] = useState<Record<string,string>>({});
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [operationStatus, setOperationStatus] = useState("");
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsInputs, setAnalyticsInputs] = useState({ targetWeightG: "", salePricePerKg: "", feedRatePercent: "", otherCostsEgp: "" });
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.every((m) => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")) setMessages(parsed.slice(-40));
      }
    } catch {}
    fetch("/api/farms", { cache: "no-store" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        const first = data?.data?.[0]?.id;
        if (first) { setFarmId(first); setReady(true); }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!farmId) return;
    Promise.all([
      fetch("/api/ponds?farmId=" + encodeURIComponent(farmId), { cache: "no-store" }).then(r => r.ok ? r.json() : null),
      fetch("/api/cycles?farmId=" + encodeURIComponent(farmId), { cache: "no-store" }).then(r => r.ok ? r.json() : null),
    ]).then(([p,c]) => {
      setPonds(Array.isArray(p?.data) ? p.data.map((x:any) => ({id:x.id,name:x.name})) : []);
      setCycles(Array.isArray(c?.data) ? c.data.filter((x:any) => x.status === "active").map((x:any) => ({id:x.id,name:x.name})) : []);
    }).catch(() => {});
  }, [farmId]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40))); } catch {}
    if (open && !minimized) scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open, minimized]);

  async function requestAssistantReply(history: ChatMessage[], shareFarmData = false) {
    if (!farmId || sending || !history.some((message) => message.role === "user")) return;
    setSending(true); setError("");
    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ farmId, messages: history.slice(-16), includeFarmData: shareFarmData }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "تعذر الاتصال بالمساعد");
      if (typeof result.reply !== "string" || !result.reply.trim()) throw new Error("وصل رد غير صالح من المساعد.");
      setMessages((current) => [...current, { role: "assistant", content: result.reply.trim() }]);
      setProposedAction(result.proposedAction && typeof result.proposedAction.type === "string" ? result.proposedAction as ProposedAction : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "حدث خطأ غير متوقع");
    } finally { setSending(false); }
  }

  async function sendMessage(event?: React.FormEvent) {
    event?.preventDefault();
    const text = input.trim();
    if (!text || sending || !farmId) return;
    const next: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(next); setInput("");
    setProposedAction(null);
    await requestAssistantReply(next, includeFarmData);
    setIncludeFarmData(false);
  }

  async function retryLastMessage() {
    if (sending || !messages.some((message) => message.role === "user")) return;
    setProposedAction(null);
    await requestAssistantReply(messages, false);
  }

  async function approveProposedAction() {
    if (!farmId || !proposedAction || proposalSaving) return;
    setProposalSaving(true); setOperationStatus("");
    try {
      const response = await fetch("/api/assistant/execute", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmed: true, action: proposedAction.type, payload: { ...proposedAction.payload, farmId } }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "تعذر تنفيذ الاقتراح");
      setOperationStatus("تم تنفيذ الاقتراح وحفظه بنجاح.");
      setProposedAction(null);
    } catch (e) {
      setOperationStatus(e instanceof Error ? e.message : "تعذر تنفيذ الاقتراح");
    } finally { setProposalSaving(false); }
  }

  async function loadAnalytics() {
    if (!farmId || !draft.cycleId || analyticsLoading) return;
    setAnalyticsLoading(true);
    try {
      const query = new URLSearchParams({ farmId, cycleId: draft.cycleId, ...analyticsInputs });
      const response = await fetch("/api/cycle-analytics?" + query.toString(), { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "تعذر حساب مؤشرات الدورة");
      setAnalytics(result.data);
    } catch (e) { setOperationStatus(e instanceof Error ? e.message : "تعذر حساب المؤشرات"); }
    finally { setAnalyticsLoading(false); }
  }

  function field(name: string, value: string) {
    setDraft(old => ({...old,[name]:value})); setPreview(false); setOperationStatus(""); if (name === "cycleId") setAnalytics(null);
  }

  async function saveOperation() {
    if (!farmId || !operationKind || saving) return;
    setSaving(true); setOperationStatus("");
    const payload: Record<string, unknown> = { farmId };
    if (operationKind === "feed") Object.assign(payload,{cycleId:draft.cycleId,feedName:draft.feedName,quantityKg:draft.quantityKg,feedPercentage:draft.feedPercentage || null,unitCostEgp:draft.unitCostEgp || null,notes:draft.notes || ""});
    if (operationKind === "water") Object.assign(payload,{pondId:draft.pondId,temperatureC:draft.temperatureC || null,dissolvedOxygenMgL:draft.dissolvedOxygenMgL || null,ph:draft.ph || null,ammoniaMgL:draft.ammoniaMgL || null,nitriteMgL:draft.nitriteMgL || null,salinityPpt:draft.salinityPpt || null,notes:draft.notes || ""});
    if (operationKind === "mortality") Object.assign(payload,{cycleId:draft.cycleId,fishCount:draft.fishCount,suspectedCause:draft.suspectedCause || "",notes:draft.notes || ""});
    if (operationKind === "growth_sample") Object.assign(payload,{cycleId:draft.cycleId,sampledFishCount:draft.sampledFishCount,averageWeightG:draft.averageWeightG,minWeightG:draft.minWeightG || null,maxWeightG:draft.maxWeightG || null,notes:draft.notes || ""});
    try {
      const response = await fetch("/api/assistant/execute",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({confirmed:true,action:operationKind,payload})});
      const result = await response.json().catch(()=>({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "تعذر حفظ السجل");
      setOperationStatus("تم الحفظ بنجاح.");
      setDraft({}); setPreview(false);
    } catch(e) { setOperationStatus(e instanceof Error ? e.message : "حدث خطأ أثناء الحفظ"); }
    finally { setSaving(false); }
  }

  return <>
    <button
      type="button"
      onClick={() => { setOpen((v) => !v); setMinimized(false); }}
      aria-label="افتح مساعد المزرعة الذكي"
      title="مساعد المزرعة الذكي"
      className="farm-assistant-launcher"
    >
      {open ? <X size={22}/> : <><Bot size={23}/><span>مساعد المزرعة</span><i/></>}
    </button>
    {open && <section className={`farm-assistant-panel ${minimized ? "farm-assistant-minimized" : ""}`} aria-label="محادثة مساعد المزرعة">
      <header className="farm-assistant-header">
        <div className="farm-assistant-avatar"><Sparkles size={19}/></div>
        <div className="farm-assistant-heading"><strong>مساعد المزرعة الذكي</strong><small><span/> مساعد تشغيل وتحليل</small></div>
        <button type="button" onClick={() => setMinimized((v) => !v)} aria-label="تصغير المحادثة"><Minus size={18}/></button>
        <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق المحادثة"><X size={18}/></button>
      </header>
      {!minimized && <>
        <div className="farm-assistant-messages" ref={scrollRef}>
          <div className="farm-assistant-note">أنا خبير استزراع ومساعد تخطيط وتحليل. أقدر أساعدك في بناء خطة المزرعة ومتابعة التربية والحصاد. مشاركة بيانات المزرعة تتطلب موافقتك لهذه الرسالة، ويمكنك تسجيل العمليات من هنا أو طلب اقتراحها بالكلام الطبيعي. لن يتم الحفظ إلا بعد موافقتك الصريحة على الاقتراح.</div>
          {messages.map((message, index) => <div key={index} className={`farm-chat-row ${message.role === "user" ? "farm-chat-user" : "farm-chat-bot"}`}>
            {message.role === "assistant" && <span className="farm-chat-mini-avatar"><Bot size={15}/></span>}
            <p>{message.content}</p>
          </div>)}
          {sending && <div className="farm-chat-row farm-chat-bot"><span className="farm-chat-mini-avatar"><Bot size={15}/></span><p className="farm-chat-typing"><LoaderCircle size={15}/> جاري التفكير...</p></div>}
          <div/>
        </div>
        {proposedAction && <div className="mx-3 my-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-right" dir="rtl">
          <strong className="block text-sm text-amber-950">اقتراح عملية يحتاج موافقتك</strong>
          <p className="mt-1 text-xs text-amber-900">{proposedAction.type === "pond" ? "إنشاء حوض" : proposedAction.type === "cycle" ? "إنشاء دورة وتسجيل الزريعة الأولية" : proposedAction.type === "feed" ? "تسجيل كمية العلف" : proposedAction.type === "water" ? "تسجيل قياس مياه" : proposedAction.type === "mortality" ? "تسجيل النفوق" : "تسجيل عينة وزن ونمو"}</p>
          <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-2 text-[10px] text-slate-700">{JSON.stringify(proposedAction.payload, null, 2)}</pre>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={proposalSaving} onClick={approveProposedAction} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{proposalSaving ? "جارٍ التنفيذ..." : "موافقة وتنفيذ العملية"}</button>
            <button type="button" onClick={() => setProposedAction(null)} className="rounded-lg border border-amber-400 px-3 py-2 text-xs">رفض الاقتراح</button>
          </div>
        </div>}
        {operationStatus && <p role="status" className="mx-3 my-1 text-right text-xs text-slate-700" dir="rtl">{operationStatus}</p>}
        {error && <div className="farm-assistant-error" role="alert"><span>{error}</span><button type="button" onClick={retryLastMessage} disabled={sending || !ready} className="mr-2 rounded-lg border border-current px-2 py-1 text-xs font-bold disabled:opacity-50">إعادة المحاولة</button></div>}
        <label className="flex items-start gap-2 border-t border-slate-100 bg-white px-3 py-2 text-right text-[11px] leading-5 text-slate-600" dir="rtl">
          <input type="checkbox" checked={includeFarmData} onChange={(e) => setIncludeFarmData(e.target.checked)} disabled={sending} className="mt-1"/>
          <span>أوافق على مشاركة بيانات الأحواض ودورات التربية اللازمة لتحليل هذه الرسالة واقتراح عمليات مرتبطة بها فقط. الموافقة لا تعني تنفيذ أي عملية.</span>
        </label>
        <form className="farm-assistant-compose" onSubmit={sendMessage}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={ready ? "اكتب سؤالك عن المزرعة..." : "جارٍ التحقق من تسجيل الدخول..."} disabled={!ready || sending} maxLength={2000}/>
          <button type="submit" disabled={!ready || sending || !input.trim()} aria-label="إرسال الرسالة"><Send size={18}/></button>
        </form>
        <div className="border-t border-slate-200 bg-slate-50 p-3 text-right" dir="rtl">
          <strong className="mb-2 block text-xs text-slate-700">تسجيل سريع في المزرعة</strong>
          <div className="flex flex-wrap gap-2">
            {(["feed","water","mortality","growth_sample"] as OperationKind[]).map(k => <button key={k} type="button" onClick={()=>{setOperationKind(k);setDraft({});setPreview(false);setOperationStatus("");setAnalytics(null);}} className="rounded-lg border bg-white px-3 py-2 text-xs font-semibold">{k==="feed"?"تسجيل علف":k==="water"?"قياس مياه":k==="mortality"?"تسجيل نفوق":"عينة وزن ونمو"}</button>)}
          </div>
          {operationKind && <div className="mt-3 space-y-2 rounded-xl border bg-white p-3">
            <div className="flex justify-between"><b className="text-sm">{operationKind==="feed"?"سجل التغذية":operationKind==="water"?"قياس جودة المياه":operationKind==="mortality"?"سجل النفوق":"عينة وزن ونمو"}</b><button type="button" onClick={()=>setOperationKind("")} className="text-xs">إغلاق</button></div>
            {(operationKind==="feed" || operationKind==="mortality" || operationKind==="growth_sample") && <select aria-label="دورة التربية" value={draft.cycleId||""} onChange={e=>field("cycleId",e.target.value)} className="w-full rounded-lg border p-2 text-sm"><option value="">اختر دورة التربية</option>{cycles.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}
            {operationKind==="water" && <select aria-label="الحوض" value={draft.pondId||""} onChange={e=>field("pondId",e.target.value)} className="w-full rounded-lg border p-2 text-sm"><option value="">اختر الحوض</option>{ponds.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>}
            {operationKind==="feed" && <><input placeholder="نوع العلف" value={draft.feedName||""} onChange={e=>field("feedName",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input type="number" min="0.01" step="0.01" placeholder="الكمية بالكيلو" value={draft.quantityKg||""} onChange={e=>field("quantityKg",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input type="number" min="0" max="100" step="0.1" placeholder="نسبة العلف % (اختياري)" value={draft.feedPercentage||""} onChange={e=>field("feedPercentage",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input type="number" min="0" step="0.01" placeholder="تكلفة الكيلو (اختياري)" value={draft.unitCostEgp||""} onChange={e=>field("unitCostEgp",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/></>}
            {operationKind==="water" && <div className="grid grid-cols-2 gap-2">{([["temperatureC","الحرارة °م"],["dissolvedOxygenMgL","الأكسجين mg/L"],["ph","pH"],["ammoniaMgL","الأمونيا mg/L"],["nitriteMgL","النتريت mg/L"],["salinityPpt","الملوحة ppt"]] as const).map(([k,l])=><label key={k} className="text-xs">{l}<input type="number" step="0.01" value={draft[k]||""} onChange={e=>field(k,e.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label>)}</div>}
            {operationKind==="mortality" && <><input type="number" min="1" step="1" placeholder="عدد الأسماك النافقة" value={draft.fishCount||""} onChange={e=>field("fishCount",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input placeholder="سبب النفوق المحتمل (اختياري)" value={draft.suspectedCause||""} onChange={e=>field("suspectedCause",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/></>}
            {operationKind==="growth_sample" && <><input type="number" min="1" step="1" placeholder="عدد الأسماك في العينة" value={draft.sampledFishCount||""} onChange={e=>field("sampledFishCount",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input type="number" min="0.01" step="0.01" placeholder="متوسط وزن السمكة بالجرام" value={draft.averageWeightG||""} onChange={e=>field("averageWeightG",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><div className="grid grid-cols-2 gap-2"><input type="number" min="0.01" step="0.01" placeholder="أقل وزن (اختياري)" value={draft.minWeightG||""} onChange={e=>field("minWeightG",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/><input type="number" min="0.01" step="0.01" placeholder="أعلى وزن (اختياري)" value={draft.maxWeightG||""} onChange={e=>field("maxWeightG",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/></div></>}
            <textarea placeholder="ملاحظات اختيارية" value={draft.notes||""} onChange={e=>field("notes",e.target.value)} className="w-full rounded-lg border p-2 text-sm"/>
            {preview && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">راجع البيانات. التأكيد سيحفظ السجل في قاعدة بيانات المزرعة.</p>}
            {!preview ? <button type="button" onClick={()=>setPreview(true)} className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-bold text-white">مراجعة العملية</button> : <button type="button" disabled={saving} onClick={saveOperation} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{saving?"جارٍ الحفظ...":"تأكيد الحفظ"}</button>}
            {operationKind !== "water" && <div className="mt-3 border-t pt-3">
              <strong className="block text-xs">تحليل النمو والتغذية وتوقع الحصاد</strong>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input type="number" min="1" step="1" placeholder="وزن الحصاد المستهدف g" value={analyticsInputs.targetWeightG} onChange={e=>setAnalyticsInputs(v=>({...v,targetWeightG:e.target.value}))} className="rounded-lg border p-2 text-xs"/>
                <input type="number" min="0" step="0.01" placeholder="سعر البيع جنيه/كجم" value={analyticsInputs.salePricePerKg} onChange={e=>setAnalyticsInputs(v=>({...v,salePricePerKg:e.target.value}))} className="rounded-lg border p-2 text-xs"/>
                <input type="number" min="0" max="100" step="0.1" placeholder="نسبة العلف % يوميًا" value={analyticsInputs.feedRatePercent} onChange={e=>setAnalyticsInputs(v=>({...v,feedRatePercent:e.target.value}))} className="rounded-lg border p-2 text-xs"/>
                <input type="number" min="0" step="0.01" placeholder="تكاليف أخرى بالجنيه" value={analyticsInputs.otherCostsEgp} onChange={e=>setAnalyticsInputs(v=>({...v,otherCostsEgp:e.target.value}))} className="rounded-lg border p-2 text-xs"/>
              </div>
              <button type="button" disabled={!draft.cycleId || analyticsLoading} onClick={loadAnalytics} className="mt-2 rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">{analyticsLoading?"جارٍ الحساب...":"احسب مؤشرات الدورة"}</button>
              {analytics && <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-slate-50 p-2">الناجي تقديريًا: <b>{analytics.population.estimatedSurvivors}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">الكتلة الحالية: <b>{analytics.growth.estimatedCurrentBiomassKg == null ? "غير متاحة" : Number(analytics.growth.estimatedCurrentBiomassKg).toFixed(2)+" كجم"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">FCR الظاهري: <b>{analytics.feeding.apparentFcr == null ? "يلزم عينة نمو" : Number(analytics.feeding.apparentFcr).toFixed(2)}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">العلف اليومي الحسابي: <b>{analytics.feeding.suggestedDailyFeedKg == null ? "أدخل نسبة العلف" : Number(analytics.feeding.suggestedDailyFeedKg).toFixed(2)+" كجم"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">إنتاج الحصاد المتوقع: <b>{analytics.forecast.estimatedHarvestBiomassKg == null ? "أدخل وزن الهدف" : Number(analytics.forecast.estimatedHarvestBiomassKg).toFixed(2)+" كجم"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">الإيراد المتوقع: <b>{analytics.forecast.expectedRevenueEgp == null ? "أدخل سعر البيع" : Number(analytics.forecast.expectedRevenueEgp).toFixed(2)+" جنيه"}</b></div>\n                <div className="rounded-lg bg-slate-50 p-2">متوسط النمو اليومي: <b>{analytics.growth.averageDailyGainG == null ? "يلزم عينتان" : Number(analytics.growth.averageDailyGainG).toFixed(2)+" جم/يوم"}</b></div>\n                <div className="rounded-lg bg-slate-50 p-2">موعد بلوغ الوزن المستهدف: <b>{analytics.growth.expectedHarvestDateFromGrowthTrend || "غير متاح"}</b></div>\n                <div className="rounded-lg bg-slate-50 p-2">مبيعات مسجلة: <b>{Number(analytics.financials.realizedSalesRevenueEgp || 0).toFixed(2)+" جنيه"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">وزن الحصاد الصافي: <b>{Number(analytics.harvest.netSaleableWeightKg || 0).toFixed(2)+" كجم"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">المتبقي غير المباع: <b>{Number(analytics.harvest.remainingSaleableWeightKg || 0).toFixed(2)+" كجم"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2">صافي الربح المسجل: <b>{Number(analytics.financials.realizedProfitEgp || 0).toFixed(2)+" جنيه"}</b></div>\n                <div className="rounded-lg bg-slate-50 p-2">مصروفات أخرى مسجلة: <b>{Number(analytics.financials.recordedNonFeedExpensesEgp || 0).toFixed(2)+" جنيه"}</b></div>
                <div className="rounded-lg bg-slate-50 p-2 col-span-2">الهامش بعد العلف والتكاليف المدخلة: <b>{analytics.forecast.estimatedMarginAfterEnteredCostsEgp == null ? "غير محسوب" : Number(analytics.forecast.estimatedMarginAfterEnteredCostsEgp).toFixed(2)+" جنيه"}</b></div>
                <p className="col-span-2 text-[10px] leading-5 text-amber-800">{analytics.caveats.join(" ")}</p>
              </div>}
            </div>}
            {operationStatus && <p role="status" className="text-xs">{operationStatus}</p>}
          </div>}
        </div>
        <div className="farm-assistant-footnote"><MessageCircle size={12}/> يحتفظ هذا الجهاز بسجل المحادثة</div>
      </>}
    </section>}
  </>;
}
