import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Store } from "lucide-react"

import { PendingClaimActions, RevokeClaimAction } from "@/components/admin/claim-actions"
import { EmptyState } from "@/components/admin/empty-state"
import { PageHeader } from "@/components/admin/page-header"
import { AdminPagination } from "@/components/admin/pagination"
import { oneOf, pageParam, requireViewer } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { CLAIM_ROLE_LABEL } from "@/lib/admin-labels"
import { can } from "@/lib/authz"
import { listCampsiteClaims, type CampsiteClaimRow, type ClaimTab } from "@/lib/services/admin/campsite-claims"
import { safeHttpUrl } from "@/lib/url"
import { cn } from "@/lib/utils"

export const metadata: Metadata = { title: "İşletme başvuruları" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

const link = "font-medium text-primary underline underline-offset-2"
const telHref = (p: string) => `tel:${p.replace(/[^\d+]/g, "")}`

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-[7.5rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  )
}

function WebsiteLink({ url }: { url: string }) {
  const href = safeHttpUrl(url)
  if (!href) return <span className="break-all">{url}</span>
  return (
    <a href={href} target="_blank" rel="nofollow noopener noreferrer" className={cn(link, "break-all")}>
      {new URL(href).hostname.replace(/^www\./, "")}
      <span className="sr-only"> (yeni sekmede açılır)</span>
    </a>
  )
}

function Item({ c, tab, canRevoke }: { c: CampsiteClaimRow; tab: ClaimTab; canRevoke: boolean }) {
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-lg font-semibold break-words">{c.campsite.title}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">{tab === "approved" && c.reviewedAt ? `Onaylandı: ${formatDay(c.reviewedAt)}` : `Başvuru: ${formatDay(c.createdAt)}`}</p>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {c.campsite.place ? <span>{c.campsite.place}</span> : null}
        <Link href={`/kamp/${c.campsite.slug}`} target="_blank" className={link}>
          Kamp sayfası<span className="sr-only"> (yeni sekmede açılır)</span>
        </Link>
        <Link href={`/admin/kamplar/${c.campsite.id}`} className={link}>
          Elle düzenle
        </Link>
      </p>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <section aria-label="Kampın kayıtlı bilgileri" className="rounded-lg bg-muted/60 px-3.5 py-2.5">
          <h3 className="text-sm font-semibold">Kampta kayıtlı</h3>
          <dl className="divide-y">
            <Row label="Telefon">
              {c.campsite.phone ? (
                <a href={telHref(c.campsite.phone)} className={link}>
                  {c.campsite.phone}
                </a>
              ) : (
                <span className="text-muted-foreground">Kayıtlı değil</span>
              )}
            </Row>
            <Row label="Web sitesi">{c.campsite.website ? <WebsiteLink url={c.campsite.website} /> : <span className="text-muted-foreground">Kayıtlı değil</span>}</Row>
          </dl>
        </section>
        <section aria-label="Başvuranın verdiği bilgiler" className="rounded-lg bg-secondary/50 px-3.5 py-2.5">
          <h3 className="text-sm font-semibold">Başvuranın verdiği</h3>
          <dl className="divide-y">
            <Row label="Ad soyad">{c.contactName}</Row>
            <Row label="Rolü">{CLAIM_ROLE_LABEL[c.role]}</Row>
            <Row label="Telefon">
              <a href={telHref(c.phone)} className={link}>
                {c.phone}
              </a>
            </Row>
            {c.note ? <Row label="Notu"><span className="whitespace-pre-line">{c.note}</span></Row> : null}
            <Row label="Üye">
              {c.user ? (
                <Link href={`/admin/kullanicilar/${c.user.id}`} className={link}>
                  @{c.user.username}
                </Link>
              ) : (
                <span className="text-muted-foreground">Silinmiş üye</span>
              )}
            </Row>
          </dl>
        </section>
      </div>

      {tab === "pending" ? <PendingClaimActions id={c.id} title={c.campsite.title} /> : canRevoke ? <RevokeClaimAction id={c.id} title={c.campsite.title} /> : null}
    </li>
  )
}

function Tabs({ tab, counts }: { tab: ClaimTab; counts: { pending: number; approved: number } }) {
  const items = [
    { key: "pending" as const, label: "Bekleyenler", href: "/admin/isletmeler", n: counts.pending },
    { key: "approved" as const, label: "Onaylılar", href: "/admin/isletmeler?sekme=onayli", n: counts.approved },
  ]
  return (
    <nav aria-label="Başvuru durumu" className="mb-5 flex flex-wrap gap-2">
      {items.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={tab === t.key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-[0.9375rem] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
            tab === t.key ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted"
          )}
        >
          {t.label}
          <span className="tabular-nums">({t.n})</span>
        </Link>
      ))}
    </nav>
  )
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("campsite.claim.review")
  const sp = await searchParams
  const tab: ClaimTab = oneOf(sp.sekme, ["onayli"] as const) ? "approved" : "pending"
  const result = await listCampsiteClaims(viewer, tab, pageParam(sp.sayfa))
  const canRevoke = can(viewer, "campsite.claim.revoke")
  const base = "/admin/isletmeler"
  return (
    <>
      <Tabs tab={tab} counts={result.counts} />
      {result.items.length === 0 ? (
        <div id="admin-focus" tabIndex={-1} className="outline-none">
          {tab === "pending" ? (
            <EmptyState icon={Store} title="Kuyruk boş" body="Bekleyen işletme başvurusu yok. İşletmeciler kamp sayfasından “Sahiplen” bağlantısıyla başvurunca burada görünür." />
          ) : (
            <EmptyState icon={Store} title="Henüz sahipli kamp yok" body="Onayladığın başvurular burada listelenir." />
          )}
        </div>
      ) : (
        <>
          <p id="admin-focus" tabIndex={-1} aria-live="polite" className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">
            {tab === "pending" ? `${result.total} başvuru onay bekliyor, en eski önce.` : `${result.total} kampın doğrulanmış işletmecisi var.`}
          </p>
          <ul className="flex flex-col gap-4">
            {result.items.map((c) => (
              <Item key={c.id} c={c} tab={tab} canRevoke={canRevoke} />
            ))}
          </ul>
          <AdminPagination base={base} params={tab === "approved" ? { sekme: "onayli" } : undefined} page={result.page} pages={result.pageCount} />
        </>
      )}
    </>
  )
}

export default function CampsiteClaimsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="İşletme başvuruları" lead="“Burası benim işletmem” başvuruları. Başvuranı telefonla arayarak ya da kampın kayıtlı bilgilerinden doğrula; onaylanan üye yalnızca o kampın bilgisini beklemeden güncelleyebilir." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
