import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowLeft } from "lucide-react"

import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { CategoryActions, NewCategoryButton } from "@/components/admin/forum-actions"
import { PageHeader } from "@/components/admin/page-header"
import { requireViewer } from "@/components/admin/viewer"
import { listAdminCategories } from "@/lib/services/admin/forum"

export const metadata: Metadata = { title: "Forum kategorileri" }

async function Content() {
  const viewer = await requireViewer("forum.category.manage")
  const items = await listAdminCategories(viewer)
  const nextOrder = Math.min(Math.max(0, ...items.map((c) => c.order)) + 1, 999)
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p id="admin-focus" tabIndex={-1} className="text-sm text-muted-foreground tabular-nums outline-none">
          {items.length} kategori. Konusu olan kategori silinemez.
        </p>
        <NewCategoryButton nextOrder={nextOrder} />
      </div>
      <DataTable caption="Forum kategorileri">
        <THead>
          <Th>Kategori</Th>
          <Th numeric>Sıra</Th>
          <Th>Açıklama</Th>
          <Th numeric>Yayındaki konu</Th>
          <Th>İşlem</Th>
        </THead>
        <TBody>
          {items.map((c) => (
            <Tr key={c.id}>
              <Rh>
                <Link href={`/admin/forum?kategori=${c.slug}`} className="font-medium underline-offset-2 hover:underline">
                  {c.name}
                </Link>
                <p className="font-mono text-xs text-muted-foreground">/forum/{c.slug}</p>
              </Rh>
              <Td numeric>{c.order}</Td>
              <Td className="max-w-80 text-sm">{c.description}</Td>
              <Td numeric>{c.publishedCount}</Td>
              <Td>
                <CategoryActions c={c} />
              </Td>
            </Tr>
          ))}
        </TBody>
      </DataTable>
    </>
  )
}

export default function AdminCategoriesPage() {
  return (
    <>
      <Link href="/admin/forum" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Forum
      </Link>
      <PageHeader title="Forum kategorileri" lead="Sıra numarası küçük olan önce gelir." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </>
  )
}
