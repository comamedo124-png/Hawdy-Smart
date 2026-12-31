"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Activity, Building2, ClipboardList, Cpu, Droplets, Fish, Package, Scale, LayoutDashboard, Waves, Menu, X, ChevronLeft } from "lucide-react";

const groups = [
  { title: "الرئيسية", links: [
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
  const [open, setOpen] = useState(false);
  const items = groups.map(group => <section key={group.title} className="sidebar-group">
    <p className="sidebar-group-title">{group.title}</p>
    <div className="grid gap-1">{group.links.map(({href,label,icon:Icon}) => {
      const active = href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
      return <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active?"page":undefined} className={`sidebar-link ${active?"sidebar-link-active":""}`}>
        <Icon size={18}/><span>{label}</span>{active&&<ChevronLeft className="mr-auto" size={15}/>}
      </Link>;
    })}</div>
  </section>);
  return <>
    <header className="mobile-topbar">
      <button className="mobile-menu-button" onClick={() => setOpen(true)} aria-label="فتح القائمة"><Menu size={22}/></button>
      <Link href="/" className="mobile-brand"><span className="brand-icon"><Waves size={19}/></span><span><b>حوضي الذكي</b><small>إدارة المزرعة السمكية</small></span></Link>
      <span className="mobile-status-dot" title="مساحة المزرعة الخاصة"/>
    </header>
    {open&&<button className="sidebar-backdrop" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}/>}
    <aside className={`app-sidebar ${open?"app-sidebar-open":""}`} aria-label="القائمة الرئيسية">
      <div className="sidebar-brand-row">
        <Link href="/" onClick={() => setOpen(false)} className="sidebar-brand"><span className="brand-icon"><Waves size={22}/></span><span><b>حوضي الذكي</b><small>إدارة المزرعة السمكية</small></span></Link>
        <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="إغلاق القائمة"><X size={20}/></button>
      </div>
      <div className="sidebar-farm-badge"><span/> مساحة المزرعة الخاصة</div>
      <nav className="sidebar-navigation">{items}</nav>
      <div className="sidebar-footer"><span className="sidebar-footer-icon"><Fish size={17}/></span><span><b>إدارة أذكى لمزرعتك</b><small>متابعة التشغيل والإنتاج في مكان واحد</small></span></div>
    </aside>
  </>;
}
