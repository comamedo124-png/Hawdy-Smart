"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, X, Minus, Send, LoaderCircle, Sparkles, MessageCircle } from "lucide-react";

type ChatMessage = { role: "user" | "assistant"; content: string };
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
  const [lastRequestIncludedFarmData, setLastRequestIncludedFarmData] = useState(false);
  const [error, setError] = useState("");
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
    setLastRequestIncludedFarmData(includeFarmData);
    await requestAssistantReply(next, includeFarmData);
    setIncludeFarmData(false);
  }

  async function retryLastMessage() {
    if (sending || !messages.some((message) => message.role === "user")) return;
    await requestAssistantReply(messages, lastRequestIncludedFarmData);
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
          <div className="farm-assistant-note">أنا خبير استزراع ومساعد تخطيط وتحليل. أقدر أساعدك في بناء خطة المزرعة ومتابعة التربية والحصاد. مشاركة بيانات المزرعة تتطلب موافقتك لهذه الرسالة، والحفظ الفعلي من المحادثة لم يُفعّل بعد.</div>
          {messages.map((message, index) => <div key={index} className={`farm-chat-row ${message.role === "user" ? "farm-chat-user" : "farm-chat-bot"}`}>
            {message.role === "assistant" && <span className="farm-chat-mini-avatar"><Bot size={15}/></span>}
            <p>{message.content}</p>
          </div>)}
          {sending && <div className="farm-chat-row farm-chat-bot"><span className="farm-chat-mini-avatar"><Bot size={15}/></span><p className="farm-chat-typing"><LoaderCircle size={15}/> جاري التفكير...</p></div>}
          <div/>
        </div>
        {error && <div className="farm-assistant-error" role="alert"><span>{error}</span><button type="button" onClick={retryLastMessage} disabled={sending || !ready} className="mr-2 rounded-lg border border-current px-2 py-1 text-xs font-bold disabled:opacity-50">إعادة المحاولة</button></div>}
        <form className="farm-assistant-compose" onSubmit={sendMessage}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={ready ? "اكتب سؤالك عن المزرعة..." : "جارٍ التحقق من تسجيل الدخول..."} disabled={!ready || sending} maxLength={2000}/>
          <button type="submit" disabled={!ready || sending || !input.trim()} aria-label="إرسال الرسالة"><Send size={18}/></button>
        </form>
        <div className="farm-assistant-footnote"><MessageCircle size={12}/> يحتفظ هذا الجهاز بسجل المحادثة</div>
      </>}
    </section>}
  </>;
}
