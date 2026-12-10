import type { Metadata } from "next"
import { Suspense } from "react"

import { AdminChrome, AdminChromeFallback } from "@/components/admin/admin-chrome"

export const metadata: Metadata = { title: { default: "Yönetim", template: "%s | Yönetim | Campinly" }, robots: { index: false, follow: false } }

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AdminChromeFallback />}>
      <AdminChrome>{children}</AdminChrome>
    </Suspense>
  )
}
