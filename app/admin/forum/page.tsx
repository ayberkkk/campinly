import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { FolderCog, Lock, MessagesSquare, Pin } from "lucide-react"

import { DataTable, ResultCount, Rh, RowLink, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { FilterBar } from "@/components/admin/filter-bar"
import { PageHeader } from "@/components/admin/page-header"
import { AdminPagination } from "@/components/admin/pagination"
import { ContentStatusBadge } from "@/components/admin/status-badge"
import { oneOf, pageParam, requireViewer, textParam } from "@/components/admin/viewer"
import { RelativeTime } from "@/components/forum/relative-time"
import { buttonVariants } from "@/components/ui/button"
import { CONTENT_STATE_LABEL } from "@/lib/admin-labels"
import { can } from "@/lib/authz"
import { getForumStats, listAdminCategories, listAdminTopics, TOPIC_STATES, TOPIC_STATUSES, type TopicState } from "@/lib/services/admin/forum"
import { formatCount } from "@/lib/ui/campsite-format"

export const metadata: Metadata = { title: "Forum" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

const STATE_LABEL: Record<TopicState, string> = { pinned: "Sabitlenmiş", locked: "Kilitli", unanswered: "Yanıtsız", photos: "Fotoğraflı" }

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("content.hide")
  const sp = await searchParams
  const [categories, stats] = await Promise.all([listAdminCategories(viewer), getForumStats(viewer)])
  const q = textParam(sp.q)
  const status = oneOf(sp.durum, TOPIC_STATUSES)
  const state = oneOf(sp.ozellik, TOPIC_STATES)
  const category = categories.find((c) => c.slug === textParam(sp.kategori, 200))?.slug
  const result = await listAdminTopics(viewer, { q, status, state, category, page: pageParam(sp.sayfa) })

  const waiting = [
    { n: stats.openReports, text: "açık şikâyet", href: "/admin/sikayetler" },
    { n: stats.pendingPhotos, text: "onay bekleyen fotoğraf", href: "/admin/fotograflar" },
    { n: stats.unanswered, text: "yanıtsız konu", href: "/admin/forum?ozellik=unanswered&durum=PUBLISHED" },
    { n: stats.hidden, text: "gizli konu", href: "/admin/forum?durum=HIDDEN" },
  ].filter((w) => w.n > 0)

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-2 text-[0.9375rem]">
        <p className="mr-2 tabular-nums">
          Yayında {formatCount(stats.topics)} konu, {formatCount(stats.posts)} yanıt.
        </p>
        {waiting.map((w) => (
          <Link key={w.href} href={w.href} className="inline-flex min-h-11 items-center rounded-full bg-ember/30 px-4 font-medium text-ember-foreground tabular-nums outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
            {formatCount(w.n)} {w.text}
          </Link>
        ))}
      </div>
      <FilterBar
        action="/admin/forum"
        fields={[
          { kind: "search", name: "q", label: "Ara (başlık, kullanıcı adı)", value: q },
          { kind: "select", name: "kategori", label: "Kategori", value: category, allLabel: "Tüm kategoriler", options: categories.map((c) => ({ value: c.slug, label: c.name })) },
          { kind: "select", name: "durum", label: "Durum", value: status, allLabel: "Yayında ve gizli", options: TOPIC_STATUSES.map((s) => ({ value: s, label: CONTENT_STATE_LABEL[s] })) },
          { kind: "select", name: "ozellik", label: "Özellik", value: state, allLabel: "Hepsi", options: TOPIC_STATES.map((s) => ({ value: s, label: STATE_LABEL[s] })) },
        ]}
      />
      <div className="mb-3">
        <ResultCount shown={result.items.length} total={result.total} noun="konu" />
      </div>
      {result.items.length === 0 ? (
        <EmptyState icon={MessagesSquare} title="Eşleşen konu yok" body="Aramayı ya da süzgeçleri değiştirip tekrar dene." />
      ) : (
        <DataTable caption="Forum konuları">
          <THead>
            <Th>Konu</Th>
            <Th>Kategori</Th>
            <Th>Açan</Th>
            <Th>Durum</Th>
            <Th numeric>Yanıt</Th>
            <Th>Son ileti</Th>
          </THead>
          <TBody>
            {result.items.map((t) => (
              <Tr key={t.id} interactive>
                <Rh>
                  <RowLink href={`/admin/forum/${t.id}`} className="flex max-w-96 items-center gap-1.5">
                    {t.pinned ? (
                      <>
                        <Pin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="sr-only">Sabitlenmiş: </span>
                      </>
                    ) : null}
                    {t.locked ? (
                      <>
                        <Lock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="sr-only">Kilitli: </span>
                      </>
                    ) : null}
                    <span className="truncate">{t.title}</span>
                  </RowLink>
                </Rh>
                <Td className="text-sm whitespace-nowrap">{t.category.name}</Td>
                <Td className="text-sm">
                  <Link href={`/admin/kullanicilar/${t.author.id}`} className="relative z-10 underline-offset-2 hover:underline">
                    @{t.author.username}
                  </Link>
                </Td>
                <Td>
                  <ContentStatusBadge status={t.status} />
                </Td>
                <Td numeric>{t.replyCount}</Td>
                <Td className="text-sm whitespace-nowrap">
                  <RelativeTime iso={t.lastPostAt} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </DataTable>
      )}
      <AdminPagination base="/admin/forum" params={{ q, kategori: category, durum: status, ozellik: state }} page={result.page} pages={result.pageCount} />
    </>
  )
}

async function CategoriesLink() {
  const viewer = await requireViewer()
  if (!can(viewer, "forum.category.manage")) return null
  return (
    <Link href="/admin/forum/kategoriler" className={buttonVariants({ variant: "outline" })}>
      <FolderCog aria-hidden="true" data-icon="inline-start" />
      Kategoriler
    </Link>
  )
}

export default function AdminForumPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader
        title="Forum"
        lead="Konuları bul, sabitle, kilitle, taşı, gizle ya da sil. Satıra tıklayınca konunun tüm iletileri açılır."
        actions={
          <Suspense fallback={null}>
            <CategoriesLink />
          </Suspense>
        }
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
