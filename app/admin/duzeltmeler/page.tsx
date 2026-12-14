import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ListChecks } from "lucide-react"

import { CampsiteEditReview } from "@/components/admin/campsite-edit-review"
import { EmptyState } from "@/components/admin/empty-state"
import { PageHeader } from "@/components/admin/page-header"
import { AdminPagination } from "@/components/admin/pagination"
import { pageParam, requireViewer } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { CAMPSITE_FIELD_LABEL, FEE_LABEL } from "@/lib/admin-labels"
import { listCampsiteEdits, type CampsiteEditRow } from "@/lib/services/admin/campsite-edits"

export const metadata: Metadata = { title: "Bilgi düzeltmeleri" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

function show(field: string, v: string | boolean | null): string {
  if (v === null || v === "") return "Bilinmiyor"
  if (typeof v === "boolean") return v ? "Var" : "Yok"
  return field === "fee" ? (FEE_LABEL[v as keyof typeof FEE_LABEL] ?? v) : v
}

function Item({ e }: { e: CampsiteEditRow }) {
  const link = "font-medium text-primary underline underline-offset-2"
  return (
    <li className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-lg font-semibold break-words">{e.campsite.title}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">{formatDay(e.createdAt)}</p>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
        {e.campsite.place ? <span>{e.campsite.place}</span> : null}
        <Link href={`/kamp/${e.campsite.slug}`} target="_blank" className={link}>
          Kamp sayfası<span className="sr-only"> (yeni sekmede açılır)</span>
        </Link>
        <Link href={`/admin/kamplar/${e.campsite.id}`} className={link}>
          Elle düzenle
        </Link>
        {e.submitter ? (
          <span>
            Gönderen:{" "}
            <Link href={`/admin/kullanicilar/${e.submitter.id}`} className={link}>
              @{e.submitter.username}
            </Link>{" "}
            ({e.submitter.approvedPostCount} onaylı katkı)
          </span>
        ) : null}
      </p>
      {e.note ? (
        <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-[0.9375rem] break-words whitespace-pre-line">
          <span className="font-semibold">Üyenin notu:</span> {e.note}
        </p>
      ) : null}
      <CampsiteEditReview
        id={e.id}
        title={e.campsite.title}
        changes={e.changes.map((c) => ({
          field: c.field,
          label: CAMPSITE_FIELD_LABEL[c.field] ?? c.field,
          from: show(c.field, c.from),
          to: show(c.field, c.to),
          overwrites: c.from !== null && c.from !== "" && c.from !== "UNKNOWN",
        }))}
      />
    </li>
  )
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("suggestion.review")
  const result = await listCampsiteEdits(viewer, pageParam((await searchParams).sayfa))
  if (result.items.length === 0)
    return (
      <div id="admin-focus" tabIndex={-1} className="outline-none">
        <EmptyState icon={ListChecks} title="Kuyruk boş" body="Onay bekleyen bilgi yok. Üyeler kamp sayfasından bilgi ekleyince burada görünür." />
      </div>
    )
  return (
    <>
      <p id="admin-focus" tabIndex={-1} aria-live="polite" className="mb-3 text-sm text-muted-foreground tabular-nums outline-none">
        {result.total} gönderim onay bekliyor, en eski önce.
      </p>
      <ul className="flex flex-col gap-4">
        {result.items.map((e) => (
          <Item key={e.id} e={e} />
        ))}
      </ul>
      <AdminPagination base="/admin/duzeltmeler" page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function CampsiteEditsPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Bilgi düzeltmeleri" lead="Üyelerin var olan kamplara eklediği bilgiler. Onayladığın bilgi hemen yayınlanır ve OSM güncellemesi onu ezmez." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
