import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ExternalLink, Flag } from "lucide-react"

import { AdminPagination } from "@/components/admin/pagination"
import { EmptyState } from "@/components/admin/empty-state"
import { FilterBar } from "@/components/admin/filter-bar"
import { PageHeader } from "@/components/admin/page-header"
import { ReportActions } from "@/components/admin/report-actions"
import { ContentStatusBadge, StatusBadge } from "@/components/admin/status-badge"
import { oneOf, pageParam, requireViewer } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { RelativeTime } from "@/components/forum/relative-time"
import { ADMIN_REPORT_TARGETS, REPORT_REASON_SHORT_LABEL, REPORT_STATUS_LABEL, REPORT_TARGET_LABEL } from "@/lib/admin-labels"
import { listReportGroups, type ReportGroup } from "@/lib/services/admin/moderation"

export const metadata: Metadata = { title: "Şikâyetler" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>
const STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const

function Group({ g }: { g: ReportGroup }) {
  const p = g.preview
  const missing = !p.found || p.state === "MISSING"
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-lg font-semibold">{p.typeLabel}</h2>
        {missing ? <StatusBadge tone="neutral">İçerik bulunamadı</StatusBadge> : <ContentStatusBadge status={p.state} />}
        {g.status !== "OPEN" ? <ContentStatusBadge status={g.status} /> : null}
        <span className="ml-auto text-sm font-semibold tabular-nums">
          {g.reportCount} şikâyet
        </span>
      </div>

      <div className="mt-3 flex gap-4">
        {p.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- yönetim önizlemesi; depo adresi next/image alan listesinde olmayabilir
          <img src={p.imageUrl} alt="Şikâyet edilen fotoğraf" loading="lazy" className="size-24 shrink-0 rounded-lg border object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          {p.title ? <p className="font-medium break-words">{p.title}</p> : null}
          {p.excerpt ? <p className="mt-0.5 line-clamp-4 text-[0.9375rem] break-words text-foreground/80">{p.excerpt}</p> : null}
          {missing ? <p className="text-muted-foreground">Hedef kayıt artık yok; yalnızca şikâyetleri kapatabilirsin.</p> : null}
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {p.author ? (
              <span>
                Yazar:{" "}
                <Link href={p.author.href} className="font-medium text-primary underline underline-offset-2">
                  @{p.author.username}
                </Link>
              </span>
            ) : null}
            {p.contextHref ? (
              <a href={p.contextHref} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2">
                Bağlamda gör <ExternalLink className="size-3.5" aria-hidden="true" />
                <span className="sr-only">(yeni sekmede açılır)</span>
              </a>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-4 border-t pt-3">
        <ul className="flex flex-wrap gap-1.5" aria-label="Şikâyet nedenleri">
          {g.reasons.map((r) => (
            <li key={r.reason} className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-medium tabular-nums">
              {REPORT_REASON_SHORT_LABEL[r.reason]} <span className="text-muted-foreground">×{r.count}</span>
            </li>
          ))}
        </ul>
        {g.notes.length > 0 ? (
          <ul className="mt-2 flex flex-col gap-1 text-[0.9375rem] text-foreground/80">
            {g.notes.map((n, i) => (
              <li key={i} className="break-words">
                “{n}”
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-2 text-sm text-muted-foreground">
          İlk şikâyet {formatDay(g.firstAt)}, son şikâyet <RelativeTime iso={g.lastAt} withTime />
        </p>
      </div>

      <div className="mt-4">
        <ReportActions
          targetType={g.targetType}
          targetId={g.targetId}
          status={g.status}
          state={p.state}
          reportCount={g.reportCount}
          typeLabel={p.typeLabel}
          author={p.author ? { id: p.author.id, username: p.author.username } : null}
          can={p.actions}
        />
      </div>
    </li>
  )
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("report.handle")
  const sp = await searchParams
  const status = oneOf(sp.durum, STATUSES) ?? "OPEN"
  const targetType = oneOf(sp.tur, ADMIN_REPORT_TARGETS)
  const result = await listReportGroups(viewer, { status, targetType, page: pageParam(sp.sayfa) })
  const params = { durum: status === "OPEN" ? undefined : status, tur: targetType }

  return (
    <>
      <FilterBar
        action="/admin/sikayetler"
        fields={[
          { kind: "select", name: "durum", label: "Durum", value: status === "OPEN" ? undefined : status, allLabel: REPORT_STATUS_LABEL.OPEN, options: [{ value: "RESOLVED", label: REPORT_STATUS_LABEL.RESOLVED }, { value: "DISMISSED", label: REPORT_STATUS_LABEL.DISMISSED }] },
          { kind: "select", name: "tur", label: "Tür", value: targetType, allLabel: "Tüm türler", options: ADMIN_REPORT_TARGETS.map((t) => ({ value: t, label: REPORT_TARGET_LABEL[t] })) },
        ]}
      />
      <p id="admin-focus" tabIndex={-1} aria-live="polite" className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">
        {result.total} içerik
      </p>
      {result.items.length === 0 ? (
        <EmptyState
          icon={Flag}
          title={status === "OPEN" ? "Kuyruk boş" : "Bu süzgeçte kayıt yok"}
          body={status === "OPEN" ? "Bekleyen şikâyet yok. Yeni şikâyet gelince burada görünür." : "Süzgeci değiştirip tekrar bakabilirsin."}
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {result.items.map((g) => (
            <Group key={g.key} g={g} />
          ))}
        </ul>
      )}
      <AdminPagination base="/admin/sikayetler" params={params} page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function ReportsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Şikâyetler" lead="Aynı içeriğe gelen şikâyetler tek satırda toplanır; en çok şikâyet alan ve en eski önce." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
