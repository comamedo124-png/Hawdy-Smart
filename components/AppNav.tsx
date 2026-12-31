import Link from "next/link";
import { Activity, Building2, ClipboardList, Cpu, Droplets, Fish, Package, Scale, LayoutDashboard, Waves } from "lucide-react";

const links = [
  { href: "/", label: "الأحواض", icon: Building2 },
  { href: "/management", label: "مركز الإدارة", icon: LayoutDashboard },
  { href: "/cycles", label: "دورات التربية", icon: Fish },
  { href: "/operations", label: "التشغيل والمياه", icon: Droplets },
  { href: "/sensors", label: "الحساسات", icon: Cpu },
  { href: "/harvest", label: "الحصاد", icon: Scale },
  { href: "/resources", label: "المخزون والحسابات", icon: Package },
  { href: "/insights", label: "التحليلات", icon: Activity },
  { href: "/reports/cycles", label: "التقارير", icon: ClipboardList },
];

export default function AppNav() {
  return (
    <nav aria-label="القائمة الرئيسية" className="sticky top-0 z-40 border-b border-teal-100/80 bg-white/95 shadow-sm backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-3 py-2.5 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2 rounded-xl px-2 py-1.5 text-teal-950 transition hover:bg-teal-50">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-teal-700 to-emerald-500 text-white shadow-md"><Waves size={20}/></span>
          <span><b className="block text-sm font-black">حوضي الذكي</b><small className="block text-[9px] font-semibold text-teal-700">إدارة المزرعة السمكية</small></span>
        </Link>
        <div className="h-8 w-px shrink-0 bg-slate-200"/>
        <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1 [scrollbar-width:thin]">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex shrink-0 items-center gap-2 rounded-xl border border-transparent px-3 py-2 text-xs font-bold text-slate-600 transition hover:border-teal-100 hover:bg-teal-50 hover:text-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
              <Icon size={15}/>{label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
