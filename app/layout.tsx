import type { Metadata } from "next";
import "./globals.css";
import FarmAssistant from "@/components/FarmAssistant";

export const metadata: Metadata = {
  title: "حوضي الذكي | إدارة المزارع السمكية",
  description: "منصة ذكية لإدارة وتشغيل المزارع السمكية ومتابعة الأحواض والإنتاج والتكاليف.",
  applicationName: "حوضي الذكي",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}<FarmAssistant/></body></html>;
}
