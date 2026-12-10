import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { Copy } from "lucide-react"

import { DataTable, ResultCount, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { DuplicateActions } from "@/components/admin/duplicate-actions"
import { EmptyState } from "@/components/admin/empty-state"
import { AdminPagination } from "@/components/admin/pagination"
import { PageHeader } from "@/components/admin/page-header"
import { pageParam, requireViewer, textParam } from "@/components/admin/viewer"
import { FilterBar } from "@/components/admin/filter-bar"
import { CAMPSITE_KIND_LABEL, CAMPSITE_SOURCE_LABEL, FEE_LABEL, type CampsiteSourceValue } from "@/lib/admin-labels"
import { listDuplicateCandidates, type DuplicateRow } from "@/lib/services/admin/duplicates"

export const metadata: Metadata = { title: "Mükerrer adaylar" }

type SP = Promise<{ [k: string]: string | string[] | undefined }>
const src = (s: string) => CAMPSITE_SOURCE_LABEL[s as CampsiteSourceValue] ?? s
const RADII = [100, 200, 500, 1000, 2000]
const SIMS = [0.3, 0.4, 0.5, 0.6, 0.8]
const DEFAULT_RADIUS = 200
const DEFAULT_SIM = 0.4

type Info = DuplicateRow["a"]

/** İki taraf da "İsimsiz kamp alanı" olabilir: il/ilçe, tür, ücret, yorum sayısı ve slug ile ayırt edilir. */
function Side({ info, source }: { info: Info; source: string }) {
  return (
    <div className="max-w-64">
      <Link href={`/admin/kamplar/${info.id}`} className="font-medium text-primary underline underline-offset-2 break-words">
        {info.displayName}
      </Link>
      <p className="mt-0.5 text-sm text-foreground/80">
        {[info.province, info.district].filter(Boolean).join(" / ") || "Konum bilinmiyor"} · {src(source)}
      </p>
      <p className="text-sm text-muted-foreground">
        {CAMPSITE_KIND_LABEL[info.kind]} · {FEE_LABEL[info.fee]} · {info.reviewCount} yorum
      </p>
      <p className="font-mono text-xs break-all text-muted-foreground">{info.slug}</p>
    </div>
  )
}

async function Content({ searchParams }: { searchParams: SP }) {
  const viewer = await requireViewer("campsite.merge")
  const sp = await searchParams
  const radius = RADII.find((r) => String(r) === textParam(sp.yaricap, 6))
  const sim = SIMS.find((x) => String(x) === textParam(sp.benzerlik, 4))
  const result = await listDuplicateCandidates(viewer, pageParam(sp.sayfa), { radiusM: radius, minSimilarity: sim })
  const params = { yaricap: radius ? String(radius) : undefined, benzerlik: sim ? String(sim) : undefined }
  return (
    <>
      <FilterBar
        action="/admin/kamplar/mukerrer"
        fields={[
          { kind: "select", name: "yaricap", label: "En çok mesafe", value: radius ? String(radius) : undefined, allLabel: `${DEFAULT_RADIUS} m (varsayılan)`, options: RADII.filter((r) => r !== DEFAULT_RADIUS).map((r) => ({ value: String(r), label: r >= 1000 ? `${r / 1000} km` : `${r} m` })) },
          { kind: "select", name: "benzerlik", label: "En az ad benzerliği", value: sim ? String(sim) : undefined, allLabel: `%${DEFAULT_SIM * 100} (varsayılan)`, options: SIMS.filter((x) => x !== DEFAULT_SIM).map((x) => ({ value: String(x), label: `%${Math.round(x * 100)}` })) },
        ]}
      />
      {result.total === 0 ? (
        <EmptyState icon={Copy} title="Mükerrer aday yok" body="Bu mesafe ve benzerlik değerlerinde aday çift bulunamadı. Mesafeyi artırıp ya da benzerliği düşürüp tekrar bakabilirsin." />
      ) : (
        <>
          <div id="admin-focus" tabIndex={-1} className="mb-3 outline-none">
            <ResultCount shown={result.items.length} total={result.total} noun="aday çift" />
          </div>
          <DataTable caption="Mükerrer aday kamp çiftleri">
            <THead>
              <Th>Kamp A</Th>
              <Th>Kamp B</Th>
              <Th numeric>Mesafe</Th>
              <Th numeric>Benzerlik</Th>
              <Th>Eylem</Th>
            </THead>
            <TBody>
              {result.items.map((r) => (
                <Tr key={`${r.aId}-${r.bId}`} className="align-top">
                  <Rh>
                    <Side info={r.a} source={r.aSource} />
                  </Rh>
                  <Td>
                    <Side info={r.b} source={r.bSource} />
                  </Td>
                  <Td numeric className="whitespace-nowrap">{Math.round(r.distanceM)} m</Td>
                  <Td numeric>%{Math.round(r.similarity * 100)}</Td>
                  <Td>
                    <DuplicateActions aId={r.aId} bId={r.bId} aName={r.a.displayName} bName={r.b.displayName} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </DataTable>
          <AdminPagination base="/admin/kamplar/mukerrer" params={params} page={result.page} pages={result.pageCount} />
        </>
      )}
    </>
  )
}

export default function DuplicatesPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Mükerrer adaylar" lead="Birbirine yakın ve adı benzer yayındaki kamp alanı çiftleri. Aynı yerse birleştir; farklıysa bir daha önerilmemesi için işaretle." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  )
}
