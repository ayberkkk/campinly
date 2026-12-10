import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ExternalLink, Inbox, TriangleAlert } from "lucide-react"

import { EmptyState } from "@/components/admin/empty-state"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { LocationPreview, SuggestionActions, SuggestionList } from "@/components/admin/suggestion-actions"
import { pageParam, requireViewer } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { CAMPSITE_FIELD_LABEL, CAMPSITE_KIND_LABEL, FEE_LABEL } from "@/lib/admin-labels"
import { listSuggestions, type SuggestionRow } from "@/lib/services/admin/suggestions"

export const metadata: Metadata = { title: "Kamp önerileri" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

function Amenities({ values }: { values: SuggestionRow["amenities"] }) {
  const entries = Object.entries(values).filter(([, v]) => v !== null && v !== undefined)
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Olanak belirtilmemiş (hepsi bilinmiyor).</p>
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Belirtilen olanaklar">
      {entries.map(([k, v]) => (
        <li key={k} className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-medium">
          {CAMPSITE_FIELD_LABEL[k] ?? k}: {v ? "Var" : "Yok"}
        </li>
      ))}
    </ul>
  )
}

function Item({ s }: { s: SuggestionRow }) {
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-lg font-semibold break-words">{s.name}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {CAMPSITE_KIND_LABEL[s.kind]} · {formatDay(s.createdAt)}
        </p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {[s.province, s.district].filter(Boolean).join(" / ") || "İl/ilçe belirlenemedi"}
        {s.submitter ? (
          <>
            {" · Öneren: "}
            <Link href={`/admin/kullanicilar/${s.submitter.id}`} className="font-medium text-primary underline underline-offset-2">
              @{s.submitter.username}
            </Link>
            <span className="tabular-nums"> ({s.submitter.approvedPostCount} onaylı katkı)</span>
          </>
        ) : (
          " · Öneren üye silinmiş"
        )}
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="flex min-w-0 flex-col gap-3">
          {s.description ? <p className="text-[0.9375rem] break-words whitespace-pre-line text-foreground/90">{s.description}</p> : <p className="text-sm text-muted-foreground">Açıklama yok.</p>}
          <Amenities values={s.amenities} />
          <p className="text-sm text-muted-foreground">
            Ücret: {FEE_LABEL[s.fee]}
            {s.feeNote ? ` (${s.feeNote})` : ""}
            {s.website ? <> · Web: <span className="break-all">{s.website}</span></> : null}
            {s.phone ? ` · Tel: ${s.phone}` : ""}
          </p>
          {s.note ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-[0.9375rem] break-words">
              <span className="font-semibold">Üyenin notu:</span> {s.note}
            </p>
          ) : null}
        </div>
        <div className="min-w-0">{s.lat !== null && s.lng !== null ? <LocationPreview id={s.id} lat={s.lat} lng={s.lng} /> : <p className="text-sm text-muted-foreground">Konum yok.</p>}</div>
      </div>

      {s.nearby.length > 0 ? (
        <div role="note" className="mt-4 rounded-lg border border-ember bg-ember/15 p-3">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            Yakında yayında kamp var: mükerrer olabilir
          </p>
          <ul className="mt-1.5 flex flex-col gap-0.5 text-[0.9375rem]">
            {s.nearby.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <Link href={`/kamp/${n.slug}`} target="_blank" className="inline-flex items-center gap-1 font-medium text-primary underline underline-offset-2">
                  {n.name} <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">(yeni sekmede açılır)</span>
                </Link>
                <span className="text-muted-foreground tabular-nums">{n.distanceM} m</span>
                <Link href={`/admin/kamplar/${n.id}`} className="text-sm font-medium text-primary underline underline-offset-2">
                  Düzenleme sayfası<span className="sr-only">: {n.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-sm text-foreground/80">Bekleyen öneri birleştirilemez: aynı yerse önce onayla, sonra “Mükerrer adaylar” sayfasından birleştir; ya da “Zaten var” gerekçesiyle reddet.</p>
        </div>
      ) : null}

      <div className="mt-4 border-t pt-4">
        <SuggestionActions id={s.id} name={s.name} nearby={s.nearby.map((n) => ({ id: n.id, name: n.name }))} />
      </div>
    </li>
  )
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("suggestion.review")
  const result = await listSuggestions(viewer, pageParam((await searchParams).sayfa))
  if (result.items.length === 0) return <div id="admin-focus" tabIndex={-1} className="outline-none"><EmptyState icon={Inbox} title="Kuyruk boş" body="Onay bekleyen kamp önerisi yok. Üyeler yeni alan önerince burada görünür." /></div>
  return (
    <>
      <p id="admin-focus" tabIndex={-1} aria-live="polite" className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">
        {result.total} öneri onay bekliyor, en eski önce.
      </p>
      <SuggestionList>
        {result.items.map((s) => (
          <Item key={s.id} s={s} />
        ))}
      </SuggestionList>
      <AdminPagination base="/admin/oneriler" page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function SuggestionsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Kamp önerileri" lead="Üyelerin önerdiği kamp alanları. Onayla, düzelterek yayına al ya da gerekçeyle reddet." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
