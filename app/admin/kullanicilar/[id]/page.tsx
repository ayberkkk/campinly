import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ArrowLeft } from "lucide-react"

import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { ContentStatusBadge } from "@/components/admin/status-badge"
import { UserActions } from "@/components/admin/user-actions"
import { UserAvatar } from "@/components/admin/user-cell"
import { RoleBadge, signInLabel, UserStatusBadge } from "@/components/admin/user-status"
import { requireViewer } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { RelativeTime } from "@/components/forum/relative-time"
import { REPORT_REASON_SHORT_LABEL } from "@/lib/admin-labels"
import { isAdmin } from "@/lib/authz"
import { getUserDetail } from "@/lib/services/admin/users"

export const metadata: Metadata = { title: "Kullanıcı" }

function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display text-lg font-semibold">
        {title}
        {count !== undefined ? <span className="ml-2 text-base font-normal text-muted-foreground tabular-nums">{count}</span> : null}
      </h2>
      {children}
    </section>
  )
}

const none = (text: string) => <p className="rounded-xl border border-dashed px-4 py-5 text-muted-foreground">{text}</p>

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer()
  const { id } = await params
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound()
  const u = await getUserDetail(viewer, id)
  if (!u) notFound()
  const admin = isAdmin(viewer)
  const REASONS = REPORT_REASON_SHORT_LABEL as Record<string, string>

  return (
    <>
      <Link href="/admin/kullanicilar" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Tüm kullanıcılar
      </Link>

      <div className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-4 sm:p-5">
        <UserAvatar name={u.displayName} src={u.avatar} size="lg" />
        <div className="min-w-0 flex-1">
          <h1 id="admin-focus" tabIndex={-1} className="font-display text-2xl font-bold break-words outline-none">{u.displayName}</h1>
          <p className="text-muted-foreground">
            @{u.username}
            {u.status !== "DELETED" ? (
              <>
                {" · "}
                <Link href={`/u/${u.username}`} target="_blank" className="text-primary underline underline-offset-2">
                  Herkese açık profil
                </Link>
              </>
            ) : null}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <RoleBadge role={u.role} />
            <UserStatusBadge u={u} />
          </div>
          {u.bio ? <p className="mt-3 max-w-prose text-[0.9375rem] break-words">{u.bio}</p> : null}
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
          {admin && u.email ? (
            <div className="col-span-2 sm:col-span-3">
              <dt className="text-muted-foreground">E-posta</dt>
              <dd className="font-medium break-all">
                {u.email} <span className="font-normal text-muted-foreground">({u.emailVerified ? "doğrulanmış" : "doğrulanmamış"})</span>
              </dd>
            </div>
          ) : null}
          {[
            ...(u.signInMethods ? [["Giriş yöntemi", signInLabel(u.signInMethods)]] : []),
            ["Katılım", formatDay(u.createdAt)],
            ["Yorum", String(u.reviewCount)],
            ["İleti", String(u.postCount)],
            ["Açık şikâyet", String(u.openReportCount)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {u.status === "DELETED" ? (
        <p className="mt-4 rounded-lg border bg-muted px-4 py-3 text-muted-foreground">Bu hesap silinmiş; yalnızca görüntüleyebilirsin.</p>
      ) : (
        <div className="mt-4">
          <UserActions user={{ id: u.id, username: u.username, role: u.role, suspended: u.suspended }} abilities={u.abilities} />
        </div>
      )}

      <Section title="Son yorumlar" count={u.recentReviews.length}>
        {u.recentReviews.length === 0 ? none("Yorumu yok.") : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {u.recentReviews.map((r) => (
              <li key={r.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 p-3.5">
                <div className="min-w-0 flex-1">
                  <Link href={r.href} target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">{r.campsiteName}</Link>
                  <p className="line-clamp-2 text-[0.9375rem] break-words text-foreground/80">{r.excerpt}</p>
                </div>
                <ContentStatusBadge status={r.status} />
                <RelativeTime iso={r.createdAt} className="text-sm text-muted-foreground" />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Son iletiler" count={u.recentPosts.length}>
        {u.recentPosts.length === 0 ? none("İletisi yok.") : (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card">
            {u.recentPosts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 p-3.5">
                <div className="min-w-0 flex-1">
                  <Link href={p.href} target="_blank" className="font-medium text-primary underline-offset-2 hover:underline">{p.topicTitle}</Link>
                  {p.isFirstPost ? <span className="ml-2 text-sm text-muted-foreground">açılış iletisi</span> : null}
                  <p className="line-clamp-2 text-[0.9375rem] break-words text-foreground/80">{p.excerpt}</p>
                </div>
                <ContentStatusBadge status={p.status} />
                <RelativeTime iso={p.createdAt} className="text-sm text-muted-foreground" />
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Hakkındaki şikâyetler" count={u.reports.length}>
        {u.reports.length === 0 ? none("Hakkında şikâyet yok.") : (
          <DataTable caption="Hakkındaki şikâyetler">
            <THead>
              <Th>Hedef</Th>
              <Th>Neden</Th>
              <Th>Durum</Th>
              <Th>Tarih</Th>
            </THead>
            <TBody>
              {u.reports.map((r) => (
                <Tr key={r.id}>
                  <Rh>{r.targetLabel}</Rh>
                  <Td>{REASONS[r.reason] ?? r.reason}</Td>
                  <Td><ContentStatusBadge status={r.status} /></Td>
                  <Td className="text-sm whitespace-nowrap tabular-nums">{formatDay(r.createdAt)}</Td>
                </Tr>
              ))}
            </TBody>
          </DataTable>
        )}
      </Section>

      <Section title="Moderasyon geçmişi" count={u.history.length}>
        {u.history.length === 0 ? none("Bu kullanıcıya uygulanmış moderasyon işlemi yok.") : (
          <ol className="divide-y overflow-hidden rounded-xl border bg-card">
            {u.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 p-3.5">
                <span className="font-medium">{h.actionLabel}</span>
                <span className="text-sm text-muted-foreground">
                  {h.actor ? `@${h.actor.username}` : "Bilinmeyen kişi"}, <RelativeTime iso={h.createdAt} withTime />
                </span>
                {h.summary ? <p className="basis-full text-[0.9375rem] break-words text-foreground/80">{h.summary}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </Section>
    </>
  )
}

export default function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
      <Content params={params} />
    </Suspense>
  )
}
