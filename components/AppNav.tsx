import Link from "next/link";
import { Activity, Building2, ClipboardList, Droplets, Fish, Package, Scale, LayoutDashboard } from "lucide-react";

const links = [
  { href: "/", label: "الأحواض", icon: Building2 },
  { href: "/management", label: "مركز الإدارة", icon: LayoutDashboard },
  { href: "/cycles", label: "دورات التربية", icon: Fish },
  { href: "/operations", label: "التشغيل والقياسات", icon: Droplets },
  { href: "/harvest", label: "الحصاد", icon: Scale },
  { href: "/resources", label: "المخزون والحسابات", icon: Package },
  { href: "/insights", label: "التحليلات", icon: Activity },
  { href: "/reports/cycles", label: "التقارير", icon: ClipboardList },
];

export default function AppNav() {
  return (
    <nav aria-label="القائمة الرئيسية" className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 py-2.5 sm:px-6">
        {links.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-teal-50 hover:text-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600">
            <Icon size={15} />{label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
