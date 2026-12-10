import type { Metadata } from "next"
import { Suspense } from "react"

import { LandingEditor } from "@/components/admin/landing-editor"
import { PageHeader } from "@/components/admin/page-header"
import { requireViewer } from "@/components/admin/viewer"
import { getLandingEditor } from "@/lib/services/site-content"

export const metadata: Metadata = { title: "Site metinleri" }

async function Content() {
  const viewer = await requireViewer("site.content.edit")
  const data = await getLandingEditor(viewer)
  // Anahtar yok: kayıt sonrası sayfa yeniden çizilse de düzenleyici yerinde kalır (odak ve yazılanlar korunur).
  // Düzenleyici kendi `saved` durumunu kayıt yanıtından günceller.
  return <LandingEditor data={data} />
}

export default function SiteContentPage() {
  return (
    <>
      <PageHeader
        title="Site metinleri"
        lead="Ana sayfadaki başlıklar, açıklamalar ve sık sorulanlar. Yalnızca değiştirdiğin metinler kaydedilir; kalanlar varsayılan metinden gelir. Bağlantılar, görseller ve sayılar burada değil."
      />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </>
  )
}
