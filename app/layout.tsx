import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "./pwa-register";

export const metadata: Metadata = {
  title: "مزرعتي السمكية | إدارة المزارع السمكية",
  description: "منصة ذكية لإدارة وتشغيل مزرعة الدكتور صالح السمكية ومتابعة الأحواض والإنتاج والتكاليف.",
  applicationName: "مزرعتي السمكية",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "مزرعتي السمكية", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg", shortcut: "/icons/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#1455b8",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body><PwaRegister />{children}</body></html>;
}
