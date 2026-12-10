import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowLeft } from "lucide-react"

import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { MergeForm } from "@/components/admin/merge-form"
import { PageHeader } from "@/components/admin/page-header"
import { ContentStatusBadge } from "@/components/admin/status-badge"
import { requireViewer } from "@/components/admin/viewer"
import { CAMPSITE_FIELD_LABEL, CAMPSITE_KIND_LABEL, CAMPSITE_SOURCE_LABEL, CAMPSITE_TRISTATE_FIELDS, FEE_LABEL } from "@/lib/admin-labels"
import { getMergePreview, type MergeSide } from "@/lib/services/admin/merge"

export const metadata: Metadata = { title: "Kamp alanlarını birleştir" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>
const ID = /^[a-z0-9]{10,40}$/
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? ""

const BLOCK: Record<string, string> = {
  same: "Aynı kamp alanını kendisiyle birleştiremezsin.",
  merged: "Bu kamplardan biri zaten başka bir kayıtla birleştirilmiş.",
  status: "Yalnızca yayındaki ya da gizli kamp alanları birleştirilebilir.",
}

/** Ham değerleri Türkçeye çevirir: tür, ücret, olanaklar (boş = Bilinmiyor). */
function show(key: string, v: string | number | boolean | null | undefined): string {
  if (key === "kind") return CAMPSITE_KIND_LABEL[v as keyof typeof CAMPSITE_KIND_LABEL] ?? String(v ?? "-")
  if (key === "fee") return FEE_LABEL[v as keyof typeof FEE_LABEL] ?? "Bilinmiyor"
  if ((CAMPSITE_TRISTATE_FIELDS as readonly string[]).includes(key)) return v === true ? "Var" : v === false ? "Yok" : "Bilinmiyor"
  return v === null || v === undefined || v === "" ? "-" : String(v)
}

function rows(a: MergeSide, b: MergeSide): { label: string; a: string; b: string }[] {
  const keys = [...new Set([...Object.keys(a.fields), ...Object.keys(b.fields)])]
  return [
    { label: "Kaynak", a: CAMPSITE_SOURCE_LABEL[a.source], b: CAMPSITE_SOURCE_LABEL[b.source] },
    { label: "İl / ilçe", a: [a.province, a.district].filter(Boolean).join(" / ") || "-", b: [b.province, b.district].filter(Boolean).join(" / ") || "-" },
    ...keys.map((k) => ({ label: CAMPSITE_FIELD_LABEL[k] ?? k, a: show(k, a.fields[k]), b: show(k, b.fields[k]) })),
    { label: "Puan", a: a.ratingCount ? `${a.ratingAvg.toFixed(1).replace(".", ",")} (${a.ratingCount})` : "-", b: b.ratingCount ? `${b.ratingAvg.toFixed(1).replace(".", ",")} (${b.ratingCount})` : "-" },
    { label: "Yorum", a: String(a.reviewCount), b: String(b.reviewCount) },
    { label: "Fotoğraf", a: String(a.photoCount), b: String(b.photoCount) },
    { label: "Kamp yaptı", a: String(a.stayCount), b: String(b.stayCount) },
    { label: "Favori", a: String(a.favoriteCount), b: String(b.favoriteCount) },
    { label: "Forum konusu", a: String(a.topicCount), b: String(b.topicCount) },
    { label: "Kilitli alan", a: a.lockedFields.map((f) => CAMPSITE_FIELD_LABEL[f] ?? f).join(", ") || "-", b: b.lockedFields.map((f) => CAMPSITE_FIELD_LABEL[f] ?? f).join(", ") || "-" },
  ]
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("campsite.merge")
  const sp = await searchParams
  const aId = first(sp.a)
  const bId = first(sp.b)
  const preview = ID.test(aId) && ID.test(bId) ? await getMergePreview(viewer, aId, bId) : null
  if (!preview) {
    return (
      <EmptyState title="Birleştirilecek çift seçilmedi" body="Mükerrer adaylar sayfasından bir çift seç; ya da bu sayfaya iki kamp kimliğiyle gel.">
        <Link href="/admin/kamplar/mukerrer" className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
          Mükerrer adaylara git
        </Link>
      </EmptyState>
    )
  }
  const { a, b } = preview
  return (
    <>
      <p className="mb-4 text-muted-foreground tabular-nums">
        {preview.distanceM !== null ? `Aralarındaki mesafe: ${Math.round(preview.distanceM)} m.` : "Konum bilgisi eksik; mesafe hesaplanamadı."}
      </p>
      <DataTable caption="İki kamp alanının karşılaştırması">
        <THead>
          <Th>Alan</Th>
          <Th>
            <span className="text-foreground">{a.displayName}</span> <ContentStatusBadge status={a.status} />
          </Th>
          <Th>
            <span className="text-foreground">{b.displayName}</span> <ContentStatusBadge status={b.status} />
          </Th>
        </THead>
        <TBody>
          {rows(a, b).map((r) => (
            <Tr key={r.label} className={r.a !== r.b ? "bg-accent/30" : undefined}>
              <Rh className="text-sm font-medium whitespace-nowrap">{r.label}</Rh>
              <Td className="max-w-80 text-sm break-words whitespace-normal">{r.a}</Td>
              <Td className="max-w-80 text-sm break-words whitespace-normal">{r.b}</Td>
            </Tr>
          ))}
        </TBody>
      </DataTable>
      <p className="mt-2 text-sm text-muted-foreground">Farklı olan satırlar hafif renkli.</p>
      <div className="mt-8 max-w-3xl">
        {preview.blocked ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 font-medium">{BLOCK[preview.blocked]}</p>
        ) : a.status !== "PUBLISHED" && b.status !== "PUBLISHED" ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 font-medium">{BLOCK.status}</p>
        ) : (
          <MergeForm a={{ id: a.id, displayName: a.displayName, slug: a.slug, status: a.status }} b={{ id: b.id, displayName: b.displayName, slug: b.slug, status: b.status }} />
        )}
      </div>
    </>
  )
}

export default function MergePage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <Link href="/admin/kamplar/mukerrer" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Mükerrer adaylar
      </Link>
      <PageHeader title="Kamp alanlarını birleştir" lead="İki kaydı karşılaştır, kalacak olanı seç. Bu işlem geri alınamaz." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
