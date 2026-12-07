import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppAlertsProvider } from "@/components/AppAlerts";
import WorkspaceNavigation from "@/components/WorkspaceNavigation";
import LegacyServiceWorkerCleanup from "@/components/LegacyServiceWorkerCleanup";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#075985",
};

export const metadata: Metadata = {
  title: "Moto Repuestos | Ventas",
  description: "Ventas e inventario de refacciones para motocicleta.",
  icons: {
    icon: "/icons/moto-repuestos.svg",
    apple: "/icons/moto-repuestos-192.png",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Moto Repuestos",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900">
        <LegacyServiceWorkerCleanup />
        <AppAlertsProvider>
          <WorkspaceNavigation>{children}</WorkspaceNavigation>
        </AppAlertsProvider>
      </body>
    </html>
  );
}