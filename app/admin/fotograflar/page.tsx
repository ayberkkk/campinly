import type { Metadata } from "next"
import { Suspense } from "react"
import { ImageIcon } from "lucide-react"

import { EmptyState } from "@/components/admin/empty-state"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { PhotoReviewGrid } from "@/components/admin/photo-review-grid"
import { pageParam, requireViewer } from "@/components/admin/viewer"
import { listPendingPhotos } from "@/lib/services/admin/photos-review"

export const metadata: Metadata = { title: "Fotoğraf onayı" }

async function Content({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const viewer = await requireViewer("content.hide")
  const result = await listPendingPhotos(viewer, pageParam((await searchParams).sayfa))
  if (result.items.length === 0) {
    return (
      <div id="admin-focus" tabIndex={-1} className="outline-none">
        <EmptyState icon={ImageIcon} title="Kuyruk boş" body="Onay bekleyen fotoğraf yok. Üyeler yeni fotoğraf yükleyince burada görünür." />
      </div>
    )
  }
  return (
    <>
      <p id="admin-focus" tabIndex={-1} className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">{result.total} fotoğraf onay bekliyor, en eski önce.</p>
      <PhotoReviewGrid items={result.items} />
      <AdminPagination base="/admin/fotograflar" page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function PhotosPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  return (
    <>
      <PageHeader title="Fotoğraf onayı" lead="Üyelerin yüklediği fotoğraflar yayınlanmadan önce buradan geçer." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
