import type { Metadata } from "next"
import { Suspense } from "react"
import { Lock, Tent } from "lucide-react"

import { BulkHideMissing } from "@/components/admin/bulk-hide"
import { DataTable, ResultCount, Rh, RowLink, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { FilterBar } from "@/components/admin/filter-bar"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { ContentStatusBadge, StatusBadge } from "@/components/admin/status-badge"
import { oneOf, pageParam, requireViewer, textParam } from "@/components/admin/viewer"
import { formatDay } from "@/components/forum/format"
import { CAMPSITE_SOURCES, CAMPSITE_SOURCE_LABEL, CAMPSITE_STATUSES, CAMPSITE_STATUS_LABEL } from "@/lib/admin-labels"
import { listCampsites, listProvinceOptions } from "@/lib/services/admin/campsites"

export const metadata: Metadata = { title: "Kamp alanları" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("campsite.edit")
  const sp = await searchParams
  const q = textParam(sp.q)
  const status = oneOf(sp.durum, CAMPSITE_STATUSES)
  const source = oneOf(sp.kaynak, CAMPSITE_SOURCES)
  const provinces = await listProvinceOptions(viewer)
  const province = provinces.find((p) => p.slug === textParam(sp.il, 60))?.slug
  const missing = sp.kayip === "1"
  const unnamed = sp.isimsiz === "1"
  const result = await listCampsites(viewer, { q, status, source, province, missing, unnamed, page: pageParam(sp.sayfa) })
  const params = { q, durum: status, kaynak: source, il: province, kayip: missing ? "1" : undefined, isimsiz: unnamed ? "1" : undefined }
  const hideable = missing ? result.items.filter((c) => c.status === "PUBLISHED").map((c) => c.id) : []

  return (
    <>
      <FilterBar
        action="/admin/kamplar"
        fields={[
          { kind: "search", name: "q", label: "Ara (ad, slug)", value: q },
          { kind: "select", name: "durum", label: "Durum", value: status, allLabel: "Tüm durumlar", options: CAMPSITE_STATUSES.map((s) => ({ value: s, label: CAMPSITE_STATUS_LABEL[s] })) },
          { kind: "select", name: "kaynak", label: "Kaynak", value: source, allLabel: "Tüm kaynaklar", options: CAMPSITE_SOURCES.map((s) => ({ value: s, label: CAMPSITE_SOURCE_LABEL[s] })) },
          { kind: "select", name: "il", label: "İl", value: province, allLabel: "Tüm iller", options: provinces.map((p) => ({ value: p.slug, label: p.name })) },
          { kind: "check", name: "kayip", label: "OSM'de kayıp", value: missing },
          { kind: "check", name: "isimsiz", label: "İsimsiz", value: unnamed },
        ]}
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <ResultCount shown={result.items.length} total={result.total} noun="kamp alanı" />
        {missing ? <BulkHideMissing ids={hideable} /> : null}
      </div>
      {result.items.length === 0 ? (
        <EmptyState icon={Tent} title="Eşleşen kamp alanı yok" body="Aramayı ya da süzgeçleri değiştirip tekrar dene." />
      ) : (
        <DataTable caption="Kamp alanları">
          <THead>
            <Th>Kamp alanı</Th>
            <Th>İl / ilçe</Th>
            <Th>Kaynak</Th>
            <Th>Durum</Th>
            <Th numeric>Puan</Th>
            <Th numeric>Yorum</Th>
            <Th numeric>Kilitli alan</Th>
          </THead>
          <TBody>
            {result.items.map((c) => (
              <Tr key={c.id} interactive>
                <Rh>
                  <RowLink href={`/admin/kamplar/${c.id}`} className="block max-w-72 truncate">
                    {c.displayName}
                    {c.unnamed ? <span className="font-normal text-muted-foreground"> (isimsiz)</span> : null}
                  </RowLink>
                  <p className="max-w-72 truncate font-mono text-xs text-muted-foreground">{c.slug}</p>
                </Rh>
                <Td className="text-sm whitespace-nowrap">{[c.province, c.district].filter(Boolean).join(" / ") || <span className="text-muted-foreground">-</span>}</Td>
                <Td className="text-sm">{CAMPSITE_SOURCE_LABEL[c.source]}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1.5">
                    <ContentStatusBadge status={c.status} />
                    {c.osmMissingSince ? <StatusBadge tone="warn">OSM’de kayıp · {formatDay(c.osmMissingSince)}</StatusBadge> : null}
                  </div>
                </Td>
                <Td numeric>{c.ratingCount > 0 ? c.ratingAvg.toFixed(1).replace(".", ",") : <span className="text-muted-foreground">-</span>}</Td>
                <Td numeric>{c.reviewCount}</Td>
                <Td numeric>
                  {c.lockedCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      {c.lockedCount}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </Td>
              </Tr>
            ))}
          </TBody>
        </DataTable>
      )}
      <AdminPagination base="/admin/kamplar" params={params} page={result.page} pages={result.pageCount} />
    </>
  )
}

export default function CampsitesPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Kamp alanları" lead="Kamp alanlarını ara, düzelt, gizle ya da yayınla. Elle düzeltilen alanlar kilitlenir ve OSM içe aktarması onları ezmez." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
