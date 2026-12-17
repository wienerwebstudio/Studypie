import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/quicksand/wght.css";
import "./globals.css";
import { Toaster } from "@/components/layout/toaster";
import { ServiceWorkerRegistration } from "@/components/layout/service-worker";
import { THEME_INIT_SCRIPT } from "@/components/layout/theme";
import { publicEnv } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: publicEnv.siteUrl ? new URL(publicEnv.siteUrl) : undefined,
  title: { default: "StudyPie", template: "%s · StudyPie" },
  description: "Deine persönliche KI-Lernplattform – Karteikarten, Quiz, Lernplan und Pie, die alles erklärt.",
  applicationName: "StudyPie",
  appleWebApp: { capable: true, title: "StudyPie", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff0f5" },
    { media: "(prefers-color-scheme: dark)", color: "#2a0a14" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning className="h-full antialiased">
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
