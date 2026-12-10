import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { DatabaseZap } from "lucide-react"

import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { EmptyState } from "@/components/admin/empty-state"
import { PageHeader } from "@/components/admin/page-header"
import { StatTile } from "@/components/admin/stat-tile"
import { StatusBadge } from "@/components/admin/status-badge"
import { requireViewer } from "@/components/admin/viewer"
import { RelativeTime } from "@/components/forum/relative-time"
import { OSM_IMPORT_COMMAND } from "@/lib/admin-labels"
import { getOsmSummary } from "@/lib/services/admin/osm"

export const metadata: Metadata = { title: "OSM içe aktarma" }

const RUN_STATUS = { RUNNING: { label: "Sürüyor", tone: "warn" }, SUCCESS: { label: "Başarılı", tone: "ok" }, FAILED: { label: "Başarısız", tone: "danger" } } as const

function duration(start: string, end: string | null): string {
  if (!end) return "-"
  const s = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 1000))
  return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn`
}

async function Content() {
  const viewer = await requireViewer("osm.import")
  const sum = await getOsmSummary(viewer, 20)
  const n = (v: number) => v.toLocaleString("tr-TR")
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="OSM kaynaklı kamp" value={sum.osmCamps} />
        <StatTile label="OSM’de kayıp (yayında)" value={sum.missingPublished} hint={sum.missingPublished > 0 ? "Kamp listesinde gör" : "Kayıp yok"} href={sum.missingPublished > 0 ? "/admin/kamplar?kayip=1&kaynak=OSM&durum=PUBLISHED" : undefined} />
        <StatTile label="Kilitli alanı olan kamp" value={sum.lockedCamps} hint="OSM bunları ezmez" />
        <div className="rounded-xl border bg-card p-4">
          <p className="text-sm font-medium text-muted-foreground">Son başarılı çalıştırma</p>
          {sum.lastSuccess ? (
            <p className="mt-2 font-display text-xl font-bold">
              <RelativeTime iso={sum.lastSuccess.startedAt} withTime />
            </p>
          ) : (
            <p className="mt-2 text-muted-foreground">Henüz yok</p>
          )}
        </div>
      </div>

      <section className="mt-8" aria-labelledby="osm-komut">
        <h2 id="osm-komut" className="font-display text-lg font-semibold">
          Yeni içe aktarma
        </h2>
        <p className="mt-1 max-w-prose text-muted-foreground">İçe aktarma uzun sürer ve Overpass’a bağlıdır; arayüzden başlatılmaz. Sunucuda şu komutu çalıştır:</p>
        <pre className="mt-3 overflow-x-auto rounded-lg border bg-secondary px-4 py-3 font-mono text-sm select-all">{OSM_IMPORT_COMMAND}</pre>
      </section>

      <section className="mt-8" aria-labelledby="osm-gecmis">
        <h2 id="osm-gecmis" className="mb-3 font-display text-lg font-semibold">
          Çalıştırma geçmişi
        </h2>
        {sum.runs.length === 0 ? (
          <EmptyState icon={DatabaseZap} title="Henüz çalıştırma yok" body="İlk içe aktarma çalıştırıldığında burada görünür." />
        ) : (
          <DataTable caption="OSM içe aktarma çalıştırmaları, yeniden eskiye">
            <THead>
              <Th>Başlangıç</Th>
              <Th>Süre</Th>
              <Th>Durum</Th>
              <Th numeric>Alınan</Th>
              <Th numeric>Yeni</Th>
              <Th numeric>Güncellenen</Th>
              <Th numeric>Değişmeyen</Th>
              <Th numeric>Atlanan</Th>
              <Th numeric>Kayıp işaretlenen</Th>
            </THead>
            <TBody>
              {sum.runs.map((r) => (
                <Tr key={r.id} className="align-top">
                  <Rh className="text-sm whitespace-nowrap">
                    <RelativeTime iso={r.startedAt} withTime />
                  </Rh>
                  <Td className="text-sm whitespace-nowrap tabular-nums">{duration(r.startedAt, r.finishedAt)}</Td>
                  <Td>
                    <StatusBadge tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].label}</StatusBadge>
                    {r.error ? (
                      <details className="mt-1.5 max-w-72">
                        <summary className="cursor-pointer text-sm font-medium text-destructive">Hata ayrıntısı</summary>
                        <p className="mt-1 text-sm break-words whitespace-normal">{r.error}</p>
                      </details>
                    ) : null}
                  </Td>
                  <Td numeric>{n(r.fetched)}</Td>
                  <Td numeric>{n(r.created)}</Td>
                  <Td numeric>{n(r.updated)}</Td>
                  <Td numeric>{n(r.unchanged)}</Td>
                  <Td numeric>{n(r.skipped)}</Td>
                  <Td numeric>{n(r.markedMissing)}</Td>
                </Tr>
              ))}
            </TBody>
          </DataTable>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          Veri © OpenStreetMap katkıcıları (ODbL). OSM’de kaybolan kampları{" "}
          <Link href="/admin/kamplar?kayip=1" className="font-medium text-primary underline underline-offset-2">kamp alanları listesinde</Link> gizleyebilirsin.
        </p>
      </section>
    </>
  )
}

export default function OsmPage() {
  return (
    <>
      <PageHeader title="OSM içe aktarma" lead="OpenStreetMap verisinin içe aktarma geçmişi ve durumu." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </>
  )
}
