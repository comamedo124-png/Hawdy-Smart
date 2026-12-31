"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Bot, Send, X, Sparkles, MessageCircle, LoaderCircle, RotateCcw } from "lucide-react";

type Message = { role: "user" | "assistant"; content: string };
const starters = ["اعرض ملخص المزرعة", "آخر قراءة للمياه؟", "استهلاك العلف هذا الشهر", "هل يوجد مخزون ناقص؟"];

export default function FarmAssistant() {
  const [open,setOpen]=useState(false);
  const [farmId,setFarmId]=useState("");
  const [farmName,setFarmName]=useState("مزرعة الدكتور صالح");
  const [messages,setMessages]=useState<Message[]>([{role:"assistant",content:"أهلًا يا دكتور صالح 👋\nأنا مساعد مزرعتي السمكية. أتابع معك بيانات المزرعة المسجلة وأساعدك تفهم حالة الأحواض والتربية والتغذية والمياه والمخزون والحسابات. ابدأ بسؤالي عن أي جزء."}]);
  const [value,setValue]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const bottom=useRef<HTMLDivElement>(null);
  useEffect(()=>{fetch("/api/farms",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(b=>{const f=b?.data?.[0];if(f){setFarmId(f.id);setFarmName(f.name);}}).catch(()=>{});},[]);
  useEffect(()=>{bottom.current?.scrollIntoView({behavior:"smooth"});},[messages,busy,open]);
  async function send(text=value) {
    const question=text.trim(); if(!question||busy)return;
    if(!farmId){setError("تعذر الوصول لبيانات المزرعة. افتح رابط المسؤول من جديد.");return;}
    const prior=messages.slice(-8);
    const next=[...messages,{role:"user" as const,content:question}];
    setMessages(next);setValue("");setBusy(true);setError("");
    try{
      const res=await fetch("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({farmId,message:question,history:prior})});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.error||"تعذر الحصول على رد المساعد");
      setMessages(current=>[...current,{role:"assistant",content:data.answer}]);
    }catch(e:any){setError(e.message||"حدث خطأ أثناء الاتصال");}
    finally{setBusy(false);}
  }
  function submit(e:FormEvent){e.preventDefault();void send();}
  return <>
    <button aria-label="فتح مساعد المزرعة" onClick={()=>setOpen(v=>!v)} className="fixed bottom-5 left-4 z-50 flex items-center gap-2 rounded-full bg-teal-800 px-4 py-3 text-white shadow-xl ring-4 ring-teal-800/10 transition hover:bg-teal-700">
      {open?<X size={19}/>:<Bot size={20}/>}<span className="text-sm font-extrabold">{open?"إغلاق المساعد":"مساعد الدكتور صالح"}</span>
    </button>
    {open&&<section dir="rtl" className="fixed bottom-20 left-3 z-50 flex h-[min(620px,calc(100dvh-112px))] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-2xl">
      <header className="flex items-center gap-3 bg-gradient-to-l from-[#103b38] to-[#087b69] p-4 text-white">
        <div className="rounded-2xl bg-white/15 p-2.5"><Bot size={23}/></div>
        <div className="min-w-0 flex-1"><b className="block text-sm">مساعد مزرعتي السمكية</b><span className="mt-0.5 block truncate text-[11px] text-teal-100">{farmName} · بيانات المزرعة</span></div>
        <span className="rounded-full bg-emerald-300/20 px-2 py-1 text-[10px]">متصل بالجلسة</span>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto bg-[#f5faf8] p-3">
        <div className="rounded-xl border border-teal-100 bg-white p-3 text-[11px] leading-5 text-slate-500"><Sparkles size={14} className="mb-1 inline text-teal-700"/> إجاباتي مبنية على السجلات المتاحة. لا أغيّر بيانات المزرعة ولا أعتبر القياسات القديمة قراءات مباشرة.</div>
        {messages.map((m,i)=><div key={i} className={m.role==="user"?"mr-8 rounded-2xl rounded-tr-sm bg-teal-800 p-3 text-sm leading-6 text-white":"ml-5 rounded-2xl rounded-tl-sm border border-slate-100 bg-white p-3 text-sm leading-6 text-slate-700 shadow-sm"}>{m.role==="assistant"&&<span className="mb-1 flex items-center gap-1 text-[10px] font-bold text-teal-800"><Bot size={12}/> مزرعتي السمكية</span>}<p className="whitespace-pre-wrap">{m.content}</p></div>)}
        {busy&&<div className="ml-5 flex items-center gap-2 rounded-2xl bg-white p-3 text-xs text-slate-500"><LoaderCircle size={15} className="animate-spin text-teal-700"/> براجع بيانات المزرعة…</div>}
        {error&&<p className="rounded-xl bg-rose-50 p-2 text-xs text-rose-700">{error}</p>}
        <div ref={bottom}/>
      </div>
      {messages.length<3&&<div className="flex flex-wrap gap-2 border-t border-slate-100 bg-white p-3">{starters.map(s=><button key={s} onClick={()=>void send(s)} className="rounded-full border border-teal-100 px-3 py-2 text-[11px] font-bold text-teal-800 hover:bg-teal-50">{s}</button>)}</div>}
      <form onSubmit={submit} className="flex items-center gap-2 border-t border-slate-100 bg-white p-3">
        <button type="button" title="بدء محادثة جديدة" onClick={()=>{setMessages([{role:"assistant",content:"أهلًا يا دكتور صالح. نبدأ متابعة جديدة؛ اسألني عن بيانات المزرعة."}]);setError("");}} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><RotateCcw size={17}/></button>
        <input value={value} onChange={e=>setValue(e.target.value)} placeholder="اكتب سؤالك عن المزرعة…" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-3 text-sm outline-none focus:border-teal-600" />
        <button disabled={!value.trim()||busy} aria-label="إرسال السؤال" className="rounded-xl bg-teal-800 p-3 text-white disabled:opacity-40"><Send size={17}/></button>
      </form>
    </section>}
  </>;
}
