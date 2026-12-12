import type { Metadata, Viewport } from "next"
import { Suspense } from "react"
import { Bricolage_Grotesque, Hanken_Grotesk, IBM_Plex_Mono } from "next/font/google"

import { MainNav } from "@/components/layout/main-nav"
import { SiteFooter } from "@/components/layout/site-footer"
import { SiteHeader } from "@/components/layout/site-header"
import { Toaster } from "@/components/ui/sonner"

import "./globals.css"

// Türkçe karakterler (ğ ş ı İ ç ö ü) için latin-ext zorunlu.
const body = Hanken_Grotesk({
  variable: "--font-body-src",
  subsets: ["latin", "latin-ext"],
  display: "swap",
})

const display = Bricolage_Grotesque({
  variable: "--font-display-src",
  subsets: ["latin", "latin-ext"],
  weight: ["600", "700"],
  display: "swap",
})

// Yalnızca koordinat/ölçü yazımı için (harita paftası etiketi). Sayılar ve K/D/G/B harfleri latin yeter.
const mono = IBM_Plex_Mono({
  variable: "--font-mono-src",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
})

const SITE_NAME = "Campinly"
const SITE_DESCRIPTION =
  "Türkiye'deki kamp ve karavan alanlarını haritada keşfet, kampçıların yorumlarını oku, forumda sohbet et."

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100"),
  title: {
    default: "Campinly | Türkiye kamp rehberi ve topluluğu",
    template: "%s | Campinly",
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: SITE_NAME,
    title: "Campinly | Türkiye kamp rehberi ve topluluğu",
    description: SITE_DESCRIPTION,
  },
  appleWebApp: { capable: true, title: SITE_NAME, statusBarStyle: "default" },
  formatDetection: { telephone: false },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } }
    : {}),
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  colorScheme: "light",
  // Sayfanın en üstündeki renkle (başlık zemini) eşleşir; bkz. DESIGN.md
  themeColor: "#ffffff",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${body.variable} ${display.variable} ${mono.variable} h-full antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#icerik"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        >
          İçeriğe geç
        </a>
        <SiteHeader />
        <main id="icerik" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </main>
        <SiteFooter />
        <Suspense fallback={<div aria-hidden="true" className="glass fixed inset-x-3 bottom-(--tabbar-inset) z-40 mx-auto h-(--tabbar-height) max-w-md rounded-full md:hidden" />}>
          <MainNav variant="tabs" />
        </Suspense>
        <Toaster position="top-center" />
      </body>
    </html>
  )
}
