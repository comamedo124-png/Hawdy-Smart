"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Building2, ClipboardList, Cpu, Droplets, Fish, Package, Scale, LayoutDashboard, Waves, ChevronLeft } from "lucide-react";

const groups = [
  { title: "نظرة عامة", links: [
    { href: "/", label: "الأحواض", icon: Building2 },
    { href: "/management", label: "مركز الإدارة", icon: LayoutDashboard },
  ]},
  { title: "التشغيل والإنتاج", links: [
    { href: "/cycles", label: "دورات التربية", icon: Fish },
    { href: "/operations", label: "التشغيل والمياه", icon: Droplets },
    { href: "/harvest", label: "الحصاد والمبيعات", icon: Scale },
  ]},
  { title: "المتابعة والتحليل", links: [
    { href: "/sensors", label: "الحساسات والتنبيهات", icon: Cpu },
    { href: "/resources", label: "المخزون والحسابات", icon: Package },
    { href: "/insights", label: "التحليلات", icon: Activity },
    { href: "/reports/cycles", label: "التقارير", icon: ClipboardList },
  ]},
];

export default function AppNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="القائمة الرئيسية" className="app-nav sticky top-0 z-40">
      <div className="mx-auto max-w-[1440px] px-3 sm:px-6">
        <div className="flex min-h-[68px] items-center gap-4">
          <Link href="/" className="brand-mark flex shrink-0 items-center gap-3 rounded-2xl px-2 py-2">
            <span className="brand-icon grid h-10 w-10 place-items-center rounded-2xl text-white"><Waves size={21}/></span>
            <span className="hidden sm:block"><b className="block text-sm font-black tracking-tight text-slate-900">حوضي الذكي</b><small className="mt-0.5 block text-[10px] font-semibold text-teal-700">إدارة المزرعة السمكية</small></span>
          </Link>
          <span className="hidden h-8 w-px bg-slate-200 lg:block"/>
          <div className="nav-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2">
            {groups.map(group => <div key={group.title} className="flex shrink-0 items-center gap-1">
              <span className="mx-2 hidden text-[10px] font-extrabold text-slate-400 xl:block">{group.title}</span>
              {group.links.map(({href,label,icon:Icon}) => {
                const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
                return <Link key={href} href={href} aria-current={active?"page":undefined} className={`nav-link flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-all ${active?"nav-link-active":"text-slate-600 hover:bg-slate-100 hover:text-slate-950"}`}>
                  <Icon size={16}/><span>{label}</span>{active&&<span className="nav-active-dot"/>}
                </Link>;
              })}
            </div>)}
          </div>
          <div className="hidden items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] font-bold text-emerald-800 md:flex"><span className="h-2 w-2 rounded-full bg-emerald-500"/> مساحة المزرعة الخاصة</div>
        </div>
      </div>
      <div className="nav-progress"/>
    </nav>
  );
}
