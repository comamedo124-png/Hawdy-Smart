"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Waves, Fish, Droplets, Cpu, Package, BarChart3, ClipboardList, CircleDollarSign, Menu, X, ChevronLeft } from "lucide-react";
import AssistantChat from "@/components/AssistantChat";

const groups = [
  { title: "إدارة المزرعة", links: [
    { href: "/management", label: "لوحة المتابعة", icon: LayoutDashboard },
    { href: "/", label: "الأحواض", icon: Waves },
    { href: "/cycles", label: "دورات التربية", icon: Fish },
  ]},
  { title: "التشغيل والرقابة", links: [
    { href: "/operations", label: "التشغيل وجودة المياه", icon: Droplets },
    { href: "/sensors", label: "الحساسات والربط الآلي", icon: Cpu },
    { href: "/resources", label: "المخزون والحسابات", icon: Package },
  ]},
  { title: "النتائج", links: [
    { href: "/harvest", label: "الحصاد الفعلي", icon: BarChart3 },
    { href: "/sales", label: "المبيعات والإيرادات", icon: CircleDollarSign },
    { href: "/insights", label: "تحليل الأداء", icon: BarChart3 },
    { href: "/reports/cycles", label: "التقارير", icon: ClipboardList },
  ]},
];

export default function AppNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return <>
    <header className="mobile-topbar">
      <button className="mobile-menu-button" onClick={() => setOpen(true)} aria-label="فتح القائمة"><Menu size={21}/></button>
      <Link href="/management" className="mobile-brand"><span className="brand-icon"><Waves size={19}/></span><span><b>مزرعتي السمكية</b><small>إدارة مزرعة الدكتور صالح</small></span></Link>
      <span className="mobile-status-dot" title="مساحة خاصة"/>
    </header>
    {open && <button className="sidebar-backdrop" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}/>}
    <aside className={`app-sidebar ${open ? "app-sidebar-open" : ""}`} aria-label="القائمة الرئيسية">
      <div className="sidebar-brand-row">
        <Link href="/management" onClick={() => setOpen(false)} className="sidebar-brand"><span className="brand-icon"><Waves size={22}/></span><span><b>مزرعتي السمكية</b><small>إدارة مزرعة الدكتور صالح</small></span></Link>
        <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X size={19}/></button>
      </div>
      <div className="sidebar-farm-badge"><span/> مزرعة واحدة · مساحة خاصة</div>
      <nav className="sidebar-navigation">
        {groups.map(group => <section key={group.title} className="sidebar-group">
          <p className="sidebar-group-title">{group.title}</p>
          <div className="grid gap-1">{group.links.map(({href,label,icon:Icon}) => {
            const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
            return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined} className={`sidebar-link ${active ? "sidebar-link-active" : ""}`}>
              <Icon size={18}/><span>{label}</span>{active && <ChevronLeft className="mr-auto" size={15}/>}
            </Link>;
          })}</div>
        </section>)}
      </nav>
      <div className="sidebar-footer"><span className="sidebar-footer-icon"><Fish size={17}/></span><span><b>إدارة أذكى لمزرعتك</b><small>كل أدوات التشغيل في مكان واحد</small></span></div>
    </aside>
    <AssistantChat />
  </>;
}
