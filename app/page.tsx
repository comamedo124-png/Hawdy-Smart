"use client";

import { useMemo, useState } from "react";
import {
  Activity, AlertTriangle, ArrowDownLeft, ArrowUpLeft, Bell, Bot, CalendarDays,
  ChevronLeft, CircleHelp, Droplets, Fish, Gauge, LayoutDashboard, Leaf,
  Menu, Plus, Search, Settings2, ShieldCheck, ShoppingBasket, Sparkles,
  ThermometerSun, TrendingUp, Wallet, Waves, Wind, X
} from "lucide-react";

type Pond = { id: number; name: string; species: string; age: number; weight: number; feed: number; status: "ممتاز" | "انتباه" | "خطر" };
type Expense = { id: number; category: string; note: string; amount: number };

const initialPonds: Pond[] = [
  { id: 1, name: "الحوض الأول", species: "بلطي نيلي", age: 115, weight: 210, feed: 65, status: "ممتاز" },
  { id: 2, name: "الحوض الثاني", species: "بوري", age: 140, weight: 320, feed: 35, status: "انتباه" },
  { id: 3, name: "حوض التحضين", species: "بلطي نيلي", age: 42, weight: 35, feed: 12, status: "خطر" },
];
const initialExpenses: Expense[] = [
  { id: 1, category: "الأعلاف", note: "علف طافي 25% و30% — دفعة أولى", amount: 185000 },
  { id: 2, category: "الزريعة", note: "زريعة بلطي نيلي وبوري", amount: 32000 },
  { id: 3, category: "كهرباء وسولار", note: "تشغيل البدالات والطلمبات", amount: 21500 },
  { id: 4, category: "العمالة", note: "رواتب العمال والحراسة", amount: 17000 },
];
const money = (n: number) => new Intl.NumberFormat("ar-EG").format(Math.round(n));
const statusStyle: Record<Pond["status"], string> = {
  "ممتاز": "bg-emerald-50 text-emerald-700 ring-emerald-100",
  "انتباه": "bg-amber-50 text-amber-700 ring-amber-100",
  "خطر": "bg-rose-50 text-rose-700 ring-rose-100",
};

export default function Home() {
  const [tab, setTab] = useState("الرئيسية");
  const [ponds, setPonds] = useState(initialPonds);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [pondModal, setPondModal] = useState(false);
  const [expenseModal, setExpenseModal] = useState(false);
  const [pondName, setPondName] = useState("");
  const [pondSpecies, setPondSpecies] = useState("بلطي نيلي");
  const [pondWeight, setPondWeight] = useState("100");
  const [expCategory, setExpCategory] = useState("الأعلاف");
  const [expNote, setExpNote] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [count, setCount] = useState("15000");
  const [weight, setWeight] = useState("180");
  const [temperature, setTemperature] = useState(24);
  const [toast, setToast] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);

  const totalFeed = ponds.reduce((sum, p) => sum + p.feed, 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  const revenue = 420000;
  const net = revenue - totalExpenses;
  const biomass = (Math.max(0, Number(count)) * Math.max(0, Number(weight))) / 1000;
  const rate = Number(weight) < 20 ? 0.06 : Number(weight) < 100 ? 0.04 : Number(weight) < 250 ? 0.03 : 0.022;
  const tempFactor = temperature < 18 ? 0.45 : temperature < 22 ? 0.75 : temperature > 31 ? 0.65 : 1;
  const dailyFeed = biomass * rate * tempFactor;
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600); };
  const nav = [
    { label: "الرئيسية", icon: LayoutDashboard },
    { label: "الأحواض", icon: Waves },
    { label: "حاسبة العلف", icon: ShoppingBasket },
    { label: "جودة المياه", icon: Droplets },
    { label: "الحسابات", icon: Wallet },
    { label: "الخبير الذكي", icon: Bot },
  ];

  function addPond() {
    if (!pondName.trim()) return notify("اكتب اسم الحوض أولاً");
    setPonds([{ id: Date.now(), name: pondName.trim(), species: pondSpecies, age: 1, weight: Math.max(1, Number(pondWeight) || 1), feed: 0, status: "ممتاز" }, ...ponds]);
    setPondName(""); setPondWeight("100"); setPondModal(false); notify("تمت إضافة الحوض");
  }
  function addExpense() {
    const amount = Number(expAmount);
    if (!amount || amount <= 0) return notify("أدخل مبلغاً صحيحاً");
    setExpenses([{ id: Date.now(), category: expCategory, note: expNote.trim() || expCategory, amount }, ...expenses]);
    setExpNote(""); setExpAmount(""); setExpenseModal(false); notify("تم تسجيل المصروف");
  }

  return (
    <main className="min-h-screen bg-[#f5f8f7]">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <aside className={`fixed inset-y-0 right-0 z-40 w-[270px] border-l border-slate-100 bg-white p-5 transition-transform lg:static lg:translate-x-0 ${mobileMenu ? "translate-x-0" : "translate-x-full"}`}>
          <div className="flex items-center gap-3 px-2 py-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-lg shadow-teal-900/15"><Fish size={25}/></div>
            <div><p className="text-lg font-black text-slate-900">حوضي الذكي</p><p className="text-[11px] font-semibold text-teal-700">إدارة المزارع السمكية</p></div>
          </div>
          <div className="my-7 rounded-2xl bg-teal-50 p-4">
            <p className="text-xs font-bold text-teal-800">مساحة العمل</p><p className="mt-1 text-sm font-extrabold text-slate-800">مزرعتي السمكية</p>
            <p className="mt-1 text-[11px] text-slate-500">سيدي سالم · كفر الشيخ</p>
          </div>
          <p className="mb-3 px-3 text-[10px] font-extrabold tracking-widest text-slate-400">القائمة الرئيسية</p>
          <nav className="space-y-1">
            {nav.map(({label, icon: Icon}) => <button key={label} onClick={() => {setTab(label);setMobileMenu(false);}} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold transition ${tab === label ? "bg-teal-700 text-white shadow-md shadow-teal-900/10" : "text-slate-500 hover:bg-slate-50 hover:text-teal-800"}`}><Icon size={18}/>{label}{label === "جودة المياه" && <span className="mr-auto h-2 w-2 rounded-full bg-amber-400"/>}</button>)}
          </nav>
          <div className="mt-8 border-t border-slate-100 pt-5"><button onClick={() => notify("سيتم تفعيل إعدادات الحساب في مرحلة الصلاحيات")} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-500 hover:bg-slate-50"><Settings2 size={18}/>الإعدادات</button></div>
          <div className="absolute bottom-5 right-5 left-5 rounded-2xl bg-slate-900 p-4 text-white"><div className="flex items-center gap-2"><ShieldCheck size={17} className="text-teal-300"/><span className="text-xs font-bold">بياناتك تحت سيطرتك</span></div><p className="mt-2 text-[10px] leading-5 text-slate-400">نسخة تأسيسية تجريبية. سيتم ربط التخزين الآمن وتسجيل الدخول لاحقاً.</p></div>
        </aside>
        {mobileMenu && <button aria-label="إغلاق القائمة" onClick={() => setMobileMenu(false)} className="fixed inset-0 z-30 bg-slate-950/30 lg:hidden"/>}
        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-slate-100 bg-white/90 px-4 py-4 backdrop-blur-xl sm:px-7">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3"><button onClick={() => setMobileMenu(true)} className="rounded-xl border border-slate-200 p-2 text-slate-600 lg:hidden"><Menu size={19}/></button><div><p className="text-xs font-semibold text-slate-400">الثلاثاء، ٢٩ ديسمبر ٢٠٢٦</p><h1 className="text-lg font-black text-slate-900 sm:text-xl">{tab}</h1></div></div>
              <div className="flex items-center gap-2"><div className="hidden items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-400 sm:flex"><Search size={15}/>ابحث في المزرعة</div><button onClick={() => notify("لا توجد تنبيهات جديدة")} className="relative rounded-xl border border-slate-200 p-2.5 text-slate-600"><Bell size={18}/><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-500"/></button><div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-100 text-sm font-black text-teal-800">م</div></div>
            </div>
          </header>
          <div className="mx-auto max-w-[1180px] space-y-6 p-4 sm:p-7">
            <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-l from-[#103f3b] via-[#0c6b5c] to-[#159b80] p-5 text-white shadow-xl shadow-teal-950/10 sm:p-7">
              <div className="soft-grid absolute inset-0 opacity-30"/>
              <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                <div><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-teal-50"><Sparkles size={13}/> لوحة تشغيل المزرعة</div><h2 className="text-2xl font-black leading-relaxed sm:text-3xl">صباح الخير، أهلاً بيك في مزرعتك</h2><p className="mt-1 max-w-xl text-xs leading-6 text-teal-50/80 sm:text-sm">تابع أحواضك، راقب جودة المياه، وخطط التغذية والإنتاج من مكان واحد.</p></div>
                <div className="grid grid-cols-2 gap-2 sm:min-w-[250px]"><div className="rounded-2xl border border-white/15 bg-white/10 p-3"><div className="flex items-center gap-2 text-[11px] text-teal-50"><ThermometerSun size={15}/> حرارة الجو</div><p className="mt-1 text-2xl font-black">24° <span className="text-xs font-semibold">م</span></p><p className="text-[10px] text-teal-100/70">سيدي سالم</p></div><div className="rounded-2xl border border-white/15 bg-white/10 p-3"><div className="flex items-center gap-2 text-[11px] text-teal-50"><Wind size={15}/> الأكسجين</div><p className="mt-1 text-2xl font-black">6.4 <span className="text-xs font-semibold">mg/L</span></p><p className="text-[10px] text-teal-100/70">قيمة تجريبية</p></div></div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {[
                {label:"إجمالي الأحواض",value:ponds.length,unit:"حوض",icon:Waves,tint:"bg-teal-50 text-teal-700",trend:"متابعة مستمرة"},
                {label:"العلف اليومي",value:totalFeed,unit:"كجم",icon:Leaf,tint:"bg-amber-50 text-amber-700",trend:"حسب بيانات الأحواض"},
                {label:"الأكسجين الذائب",value:"6.4",unit:"ملجم/لتر",icon:Wind,tint:"bg-sky-50 text-sky-700",trend:"قراءة توضيحية"},
                {label:"صافي الدورة المتوقع",value:money(net),unit:"ج.م",icon:TrendingUp,tint:"bg-emerald-50 text-emerald-700",trend:"تقديري وغير معتمد"},
              ].map((s) => <div key={s.label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-soft"><div className="flex items-center justify-between"><span className="text-[11px] font-bold text-slate-500">{s.label}</span><span className={`grid h-9 w-9 place-items-center rounded-xl ${s.tint}`}><s.icon size={18}/></span></div><p className="mt-3 text-xl font-black text-slate-900 sm:text-2xl">{s.value} <span className="text-[10px] font-bold text-slate-400">{s.unit}</span></p><p className="mt-1 text-[10px] text-slate-400">{s.trend}</p></div>)}
            </div>

            <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
              <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-soft sm:p-5">
                <div className="mb-4 flex items-center justify-between"><div><h3 className="font-black text-slate-900">الأحواض الأرضية</h3><p className="mt-1 text-[11px] text-slate-400">نظرة سريعة على حالة أحواض المزرعة</p></div><button onClick={() => setPondModal(true)} className="flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-[11px] font-bold text-white hover:bg-teal-800"><Plus size={15}/> إضافة حوض</button></div>
                <div className="space-y-3">{ponds.map(p => <div key={p.id} className="rounded-2xl border border-slate-100 p-3.5 transition hover:border-teal-100"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2.5"><div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700"><Waves size={19}/></div><div><p className="text-sm font-extrabold text-slate-800">{p.name}</p><p className="text-[10px] text-slate-400">{p.species}</p></div></div><span className={`rounded-full px-3 py-1 text-[10px] font-extrabold ring-1 ring-inset ${statusStyle[p.status]}`}>{p.status}</span></div><div className="mt-3 grid grid-cols-3 divide-x divide-x-reverse divide-slate-100 rounded-xl bg-slate-50 py-2 text-center"><div><p className="text-[10px] text-slate-400">العمر</p><p className="mt-1 text-xs font-extrabold text-slate-800">{p.age} يوم</p></div><div><p className="text-[10px] text-slate-400">متوسط الوزن</p><p className="mt-1 text-xs font-extrabold text-slate-800">{p.weight} جم</p></div><div><p className="text-[10px] text-slate-400">العلف اليومي</p><p className="mt-1 text-xs font-extrabold text-teal-700">{p.feed} كجم</p></div></div></div>)}</div>
              </div>
              <div className="space-y-5">
                <div className="rounded-2xl border border-teal-100 bg-gradient-to-br from-teal-50 to-white p-5"><div className="flex items-center gap-2 text-teal-800"><Sparkles size={18}/><h3 className="text-sm font-black">مساعد المزرعة</h3></div><p className="mt-2 text-xs leading-6 text-slate-600">راجع قراءات الأكسجين ودرجة حرارة المياه قبل تحديد كمية العلف. أوقف التغذية مؤقتاً عند الاشتباه في نقص الأكسجين إلى أن يتم قياسه والتحقق من الحالة.</p><button onClick={() => setTab("الخبير الذكي")} className="mt-4 flex items-center gap-2 text-xs font-extrabold text-teal-800">اسأل الخبير <ChevronLeft size={15}/></button></div>
                <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-soft"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-black text-slate-900">حالة الأحواض</h3><Activity size={17} className="text-teal-700"/></div>{(["ممتاز","انتباه","خطر"] as const).map((s,i) => <div key={s} className="mb-3 last:mb-0"><div className="mb-1.5 flex justify-between text-[11px]"><span className="font-bold text-slate-600">{s}</span><span className="font-extrabold text-slate-800">{ponds.filter(p=>p.status===s).length}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${i===0?"bg-emerald-500":i===1?"bg-amber-400":"bg-rose-500"}`} style={{width:`${ponds.length ? ponds.filter(p=>p.status===s).length/ponds.length*100 : 0}%`}}/></div></div>)}</div>
              </div>
            </div>

            {tab === "حاسبة العلف" && <div className="grid gap-5 lg:grid-cols-2"><div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-soft"><h3 className="font-black">حاسبة العلف التقديرية</h3><p className="mt-1 text-xs text-slate-400">تقدير أولي يحتاج ضبطاً وفق النوع والسلالة ونظام التربية والقياسات الفعلية.</p><label className="mt-5 block text-xs font-bold text-slate-600">عدد الأسماك</label><input type="number" min="0" value={count} onChange={e=>setCount(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-teal-500"/><label className="mt-4 block text-xs font-bold text-slate-600">متوسط الوزن (جرام)</label><input type="number" min="0" value={weight} onChange={e=>setWeight(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-teal-500"/><label className="mt-4 flex justify-between text-xs font-bold text-slate-600">حرارة المياه <b className="text-teal-700">{temperature}°م</b></label><input type="range" min="12" max="35" value={temperature} onChange={e=>setTemperature(Number(e.target.value))} className="mt-3 w-full accent-teal-700"/></div><div className="rounded-2xl bg-gradient-to-br from-teal-800 to-emerald-900 p-5 text-white"><p className="text-xs text-teal-100">كمية العلف اليومية المحسوبة</p><p className="mt-2 text-4xl font-black">{dailyFeed.toFixed(1)} <span className="text-sm text-teal-100">كجم/يوم</span></p><div className="mt-6 grid grid-cols-2 gap-3"><div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-teal-100">الكتلة الحيوية</p><p className="mt-1 font-extrabold">{biomass.toFixed(0)} كجم</p></div><div className="rounded-xl bg-white/10 p-3"><p className="text-[10px] text-teal-100">نسبة التغذية</p><p className="mt-1 font-extrabold">{(rate*tempFactor*100).toFixed(1)}%</p></div></div><p className="mt-4 text-[11px] leading-6 text-teal-50">لا تعتمد الكمية آلياً قبل مراجعة شهية الأسماك والأكسجين وجودة المياه وسجل التغذية.</p></div></div>}

            {tab === "الحسابات" && <div className="space-y-4"><div className="flex justify-end"><button onClick={()=>setExpenseModal(true)} className="flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white"><Plus size={15}/> إضافة مصروف</button></div><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-2xl bg-white p-4 shadow-soft"><p className="text-xs text-slate-400">الإيرادات المتوقعة</p><p className="mt-2 text-xl font-black">{money(revenue)} ج.م</p></div><div className="rounded-2xl bg-white p-4 shadow-soft"><p className="text-xs text-slate-400">المصروفات</p><p className="mt-2 text-xl font-black text-rose-600">{money(totalExpenses)} ج.م</p></div><div className="rounded-2xl bg-white p-4 shadow-soft"><p className="text-xs text-slate-400">صافي تقديري</p><p className="mt-2 text-xl font-black text-emerald-700">{money(net)} ج.م</p></div></div><div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-soft"><h3 className="mb-4 font-black">سجل المصروفات</h3>{expenses.map(e=><div key={e.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div><p className="text-sm font-bold">{e.category}</p><p className="mt-1 text-[11px] text-slate-400">{e.note}</p></div><b className="whitespace-nowrap text-sm text-rose-600">{money(e.amount)} ج.م</b></div>)}</div></div>}

            {tab === "الخبير الذكي" && <div className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-soft"><div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Bot size={27}/></div><h3 className="mt-4 text-lg font-black">الخبير السمكي الذكي</h3><p className="mx-auto mt-2 max-w-lg text-xs leading-6 text-slate-500">سيتم ربط الاستشارات وتحليل الصور من خلال خدمة خادمية آمنة. لم يتم تفعيل اتصال الذكاء الاصطناعي بعد، ولن نضع مفتاح API داخل المتصفح.</p><div className="mt-5 inline-flex items-center gap-2 rounded-full bg-amber-50 px-4 py-2 text-[11px] font-bold text-amber-700"><CircleHelp size={14}/> بانتظار إعداد خدمة API</div></div>}

            {tab === "جودة المياه" && <div className="rounded-2xl border border-amber-100 bg-amber-50 p-5"><div className="flex items-center gap-2 font-black text-amber-900"><AlertTriangle size={18}/> قراءات توضيحية وليست قياسات حساسات</div><p className="mt-2 text-xs leading-6 text-amber-800">الأكسجين وحرارة الجو الظاهران في لوحة البداية قيم تجريبية. يلزم إدخال قراءات أجهزة القياس أو ربط مستشعرات فعلية قبل إصدار تنبيهات تشغيلية.</p></div>}

            {tab === "الأحواض" && <div className="flex justify-end"><button onClick={()=>setPondModal(true)} className="flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white"><Plus size={15}/> إضافة حوض جديد</button></div>}
            <footer className="flex flex-col justify-between gap-2 border-t border-slate-200 py-5 text-[10px] text-slate-400 sm:flex-row"><span>© 2026 حوضي الذكي — جميع الحقوق محفوظة</span><span>نسخة تأسيسية · البيانات الحالية تجريبية</span></footer>
          </div>
        </section>
      </div>

      {(pondModal || expenseModal) && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4 backdrop-blur-sm"><div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl"><div className="mb-5 flex items-center justify-between"><h3 className="font-black">{pondModal ? "إضافة حوض جديد" : "تسجيل مصروف"}</h3><button onClick={()=>{setPondModal(false);setExpenseModal(false)}} className="rounded-xl bg-slate-100 p-2 text-slate-500"><X size={17}/></button></div>{pondModal ? <div className="space-y-3"><input value={pondName} onChange={e=>setPondName(e.target.value)} placeholder="اسم الحوض" className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-teal-500"/><select value={pondSpecies} onChange={e=>setPondSpecies(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><option>بلطي نيلي</option><option>بوري</option><option>مبروكة</option></select><input type="number" min="1" value={pondWeight} onChange={e=>setPondWeight(e.target.value)} placeholder="متوسط الوزن بالجرام" className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"/></div> : <div className="space-y-3"><select value={expCategory} onChange={e=>setExpCategory(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><option>الأعلاف</option><option>الزريعة</option><option>كهرباء وسولار</option><option>العمالة</option><option>أدوية ومطهرات</option><option>صيانة</option></select><input value={expNote} onChange={e=>setExpNote(e.target.value)} placeholder="بيان المصروف" className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"/><input type="number" min="1" value={expAmount} onChange={e=>setExpAmount(e.target.value)} placeholder="المبلغ بالجنيه المصري" className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"/></div>}<button onClick={pondModal?addPond:addExpense} className="mt-5 w-full rounded-xl bg-teal-700 py-3 text-sm font-extrabold text-white hover:bg-teal-800">حفظ البيانات</button></div></div>}
      {toast && <div className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-xs font-bold text-white shadow-xl">{toast}</div>}
    </main>
  );
}
