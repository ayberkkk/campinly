import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ArrowLeft, ExternalLink } from "lucide-react"

import { TopicAdminActions } from "@/components/admin/forum-actions"
import { AdminPagination } from "@/components/admin/pagination"
import { ReportActions } from "@/components/admin/report-actions"
import { ContentStatusBadge, StatusBadge } from "@/components/admin/status-badge"
import { pageParam, requireViewer } from "@/components/admin/viewer"
import { RelativeTime } from "@/components/forum/relative-time"
import { can } from "@/lib/authz"
import { getAdminTopic, listAdminCategories } from "@/lib/services/admin/forum"

export const metadata: Metadata = { title: "Forum konusu" }

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ [k: string]: string | string[] | undefined }> }
type State = "PUBLISHED" | "HIDDEN" | "DELETED" | "PENDING"

async function Content({ params, searchParams }: Props) {
  const viewer = await requireViewer("content.hide")
  const { id } = await params
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound()
  const [t, categories] = await Promise.all([getAdminTopic(viewer, id, pageParam((await searchParams).sayfa)), listAdminCategories(viewer)])
  if (!t) notFound()
  // Şikâyet kapatma ve üye eylemleri kendi sayfalarında; burada yalnızca içerik eylemleri (RESOLVED: şikâyet düğmeleri çıkmaz).
  const allowed = { hide: can(viewer, "content.hide"), restore: can(viewer, "content.hide"), delete: can(viewer, "content.delete"), warnAuthor: false, suspendAuthor: false }
  const actions = { status: "RESOLVED" as const, reportCount: 0, author: null, can: allowed }

  return (
    <>
      <Link href="/admin/forum" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Tüm konular
      </Link>
      <header className="rounded-xl border bg-card p-4 sm:p-5">
        <h1 id="admin-focus" tabIndex={-1} className="font-display text-2xl font-bold break-words outline-none">
          {t.title}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {t.category.name} kategorisinde,{" "}
          <Link href={`/admin/kullanicilar/${t.author.id}`} className="font-medium text-foreground underline underline-offset-2">
            @{t.author.username}
          </Link>{" "}
          açtı, <RelativeTime iso={t.createdAt} withTime />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ContentStatusBadge status={t.status} />
          {t.pinned ? <StatusBadge tone="info">Sabitlenmiş</StatusBadge> : null}
          {t.locked ? <StatusBadge tone="neutral">Kilitli</StatusBadge> : null}
          {t.status === "PUBLISHED" ? (
            <Link href={`/forum/${t.category.slug}/${t.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-1 px-1 text-sm font-medium text-primary underline-offset-4 hover:underline">
              Forumda aç
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> (yeni sekmede açılır)</span>
            </Link>
          ) : null}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <TopicAdminActions topic={{ id: t.id, title: t.title, status: t.status, pinned: t.pinned, locked: t.locked, category: t.category.slug }} categories={categories} />
          <ReportActions targetType="FORUM_TOPIC" targetId={t.id} state={t.status as State} typeLabel="Konu" {...actions} />
        </div>
      </header>

      <h2 className="mt-8 mb-3 font-display text-lg font-semibold">
        İletiler <span className="ml-1 text-base font-normal text-muted-foreground tabular-nums">{t.total}</span>
      </h2>
      <ol className="flex flex-col gap-3">
        {t.posts.map((p) => (
          <li key={p.id} className="rounded-xl border bg-card p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={`/admin/kullanicilar/${p.author.id}`} className="font-medium underline-offset-2 hover:underline">
                {p.author.displayName} <span className="font-normal text-muted-foreground">@{p.author.username}</span>
              </Link>
              <span className="text-sm text-muted-foreground">
                <RelativeTime iso={p.createdAt} withTime />
              </span>
              {p.isFirstPost ? <StatusBadge tone="info">İlk ileti</StatusBadge> : null}
              {p.status !== "PUBLISHED" ? <ContentStatusBadge status={p.status} /> : null}
              {p.openReports > 0 ? (
                <Link href="/admin/sikayetler">
                  <StatusBadge tone="danger">{p.openReports} açık şikâyet</StatusBadge>
                </Link>
              ) : null}
            </div>
            <p className="mt-2 max-w-prose text-[0.9375rem] break-words">{p.body}</p>
            {p.photos.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-4">
                {p.photos.map((f, i) => (
                  <li key={f.id} className="flex w-44 flex-col gap-2">
                    <a
                      href={f.largeUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Fotoğraf ${i + 1}, büyük boyu yeni sekmede aç`}
                      className="block aspect-[4/3] overflow-hidden rounded-lg bg-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi */}
                      <img src={f.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
                    </a>
                    {f.status !== "PUBLISHED" ? (
                      <span>
                        <ContentStatusBadge status={f.status} />
                      </span>
                    ) : null}
                    {f.status === "PENDING" ? (
                      <Link href="/admin/fotograflar" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                        Onay kuyruğuna git
                      </Link>
                    ) : (
                      <ReportActions targetType="PHOTO" targetId={f.id} state={f.status as State} typeLabel="Fotoğraf" {...actions} />
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            {p.isFirstPost ? null : (
              <div className="mt-3">
                <ReportActions targetType="FORUM_POST" targetId={p.id} state={p.status as State} typeLabel="İleti" {...actions} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <AdminPagination base={`/admin/forum/${t.id}`} page={t.page} pages={t.pageCount} />
    </>
  )
}

export default function AdminTopicPage(props: Props) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
      <Content {...props} />
    </Suspense>
  )
}
