import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { PenLine, Plus } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { PageHeader } from "@/components/admin/page-header"
import { StatusBadge } from "@/components/admin/status-badge"
import { requireViewer } from "@/components/admin/viewer"
import { RelativeTime } from "@/components/forum/relative-time"
import { buttonVariants } from "@/components/ui/button"
import { deleteBlogPostAction } from "@/lib/actions/blog"
import { listAdminBlogPosts } from "@/lib/services/blog"

export const metadata: Metadata = { title: "Blog" }

async function Content() {
  const viewer = await requireViewer("site.content.edit")
  const posts = await listAdminBlogPosts(viewer)
  if (!posts.length) return <EmptyState icon={PenLine} title="Henüz yazı yok" body="İlk yazıyı taslak olarak başlat; hazır olunca yayınlarsın." />
  const live = posts.filter((p) => p.status === "PUBLISHED").length
  return (
    <>
      <p id="admin-focus" tabIndex={-1} className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">
        {live} yazı yayında, {posts.length - live} taslak.
      </p>
      <DataTable caption="Blog yazıları">
        <THead>
          <Th>Yazı</Th>
          <Th>Durum</Th>
          <Th>Konu</Th>
          <Th>Son değişiklik</Th>
          <Th>İşlem</Th>
        </THead>
        <TBody>
          {posts.map((p) => (
            <Tr key={p.id}>
              <Rh className="max-w-96">
                <Link href={`/admin/blog/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                  {p.title}
                </Link>
                <p className="truncate font-mono text-xs text-muted-foreground">/blog/{p.slug}</p>
              </Rh>
              <Td>{p.status === "PUBLISHED" ? <StatusBadge tone="ok">Yayında</StatusBadge> : <StatusBadge icon={PenLine}>Taslak</StatusBadge>}</Td>
              <Td>{p.topicName}</Td>
              <Td>
                <RelativeTime iso={p.updatedAt} />
              </Td>
              <Td>
                <ConfirmDialog
                  trigger="Sil"
                  title="Yazı silinsin mi?"
                  description={p.status === "PUBLISHED" ? `“${p.title}” yayından kalkar ve silinir. Aramadan gelenler bulunamadı sayfası görür.` : `“${p.title}” taslağı silinir.`}
                  confirmLabel="Yazıyı sil"
                  destructive
                  irreversible
                  action={deleteBlogPostAction}
                  fields={{ id: p.id }}
                />
              </Td>
            </Tr>
          ))}
        </TBody>
      </DataTable>
    </>
  )
}

export default function AdminBlogPage() {
  return (
    <>
      <PageHeader
        title="Blog"
        lead="Arama motorundan gelen ziyaretçinin ilk gördüğü yer. Taslaklar yalnızca burada görünür."
        actions={
          <Link href="/admin/blog/yeni" className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden="true" />
            Yeni yazı
          </Link>
        }
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </>
  )
}
