import type { Metadata } from "next"
import { Suspense } from "react"

import { requireViewer } from "@/components/admin/viewer"
import { BarChart, type BarDatum } from "@/components/admin/bar-chart"
import { DataTable, Rh, TBody, Td, Th, THead, Tr } from "@/components/admin/data-table"
import { PageHeader } from "@/components/admin/page-header"
import { StatTile } from "@/components/admin/stat-tile"
import { can } from "@/lib/authz"
import { queueCounts } from "@/components/admin/queue-counts"
import { getActivityCounts, getGoogleUsageToday, getGrowthSeries, getSearchSummary, getSignInCounts } from "@/lib/services/admin/stats"

export const metadata: Metadata = { title: "Pano" }

const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" })
const shortFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" })

const ROWS = [
  { key: "newUsers", label: "Üye" },
  { key: "reviews", label: "Yorum" },
  { key: "topics", label: "Forum konusu" },
  { key: "posts", label: "Forum iletisi" },
  { key: "photos", label: "Yüklenen fotoğraf" },
] as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 font-display text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

async function Content() {
  const viewer = await requireViewer()
  const isAdmin = can(viewer, "stats.view")
  const [queue, activity, series, google, signIn, search] = await Promise.all([
    queueCounts(viewer),
    getActivityCounts(viewer),
    isAdmin ? getGrowthSeries(viewer, 30) : null,
    isAdmin ? getGoogleUsageToday(viewer) : null,
    isAdmin ? getSignInCounts(viewer) : null,
    isAdmin ? getSearchSummary(viewer) : null,
  ])

  const chart = (key: "newUsers" | "reviews" | "posts"): BarDatum[] =>
    (series ?? []).map((d) => {
      const date = new Date(`${d.date}T00:00:00Z`)
      return { label: dayFmt.format(date), short: shortFmt.format(date), value: d[key] }
    })

  return (
    <>
      <Section title="Bekleyenler">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile
            label="Açık şikâyet"
            value={queue.openReportTargets}
            hint={queue.openReportTargets === 0 ? "Kuyruk boş." : "içerik şikâyet bekliyor"}
            href="/admin/sikayetler"
          />
          <StatTile
            label="Onay bekleyen fotoğraf"
            value={queue.pendingPhotos}
            hint={queue.pendingPhotos === 0 ? "Kuyruk boş." : "fotoğraf onay bekliyor"}
            href="/admin/fotograflar"
          />
        </div>
      </Section>

      <Section title="Site hareketi">
        <DataTable caption="Son 7 gün, son 30 gün ve toplam sayılar">
          <THead>
            <Th>Ne</Th>
            <Th numeric>Son 7 gün</Th>
            <Th numeric>Son 30 gün</Th>
            <Th numeric>Toplam</Th>
          </THead>
          <TBody>
            {ROWS.map((r) => (
              <Tr key={r.key}>
                <Rh className="font-medium">{r.label}</Rh>
                <Td numeric>{activity.days7[r.key].toLocaleString("tr-TR")}</Td>
                <Td numeric>{activity.days30[r.key].toLocaleString("tr-TR")}</Td>
                <Td numeric>{activity.total[r.key].toLocaleString("tr-TR")}</Td>
              </Tr>
            ))}
          </TBody>
        </DataTable>
        <p className="mt-2 text-sm text-muted-foreground">Forum iletisi: konuya yazılan yanıtlar (açılış iletisi konuda sayılır).</p>
      </Section>

      {signIn ? (
        <Section title="Üyeler nasıl giriyor">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatTile label="Google" value={signIn.google} hint="yalnızca Google ile" />
            <StatTile label="E-posta" value={signIn.password} hint="e-posta ve şifreyle" />
            <StatTile label="Google + e-posta" value={signIn.both} hint="ikisini de kullanabilir" />
          </div>
        </Section>
      ) : null}

      {search ? (
        <Section title="Arama motorları">
          <div className="grid gap-3 sm:grid-cols-2">
            <StatTile label="Site haritasındaki sayfa" value={search.sitemapUrls} hint="Google'a bildirilen adresler" />
            <StatTile
              label="Yayındaki blog yazısı"
              value={search.publishedPosts}
              hint={search.draftPosts > 0 ? `${search.draftPosts} taslak yayın bekliyor` : "Bekleyen taslak yok."}
              href="/admin/blog"
            />
          </div>
        </Section>
      ) : null}

      {series ? (
        <Section title="Son 30 gün, günlük">
          <div className="grid gap-x-6 gap-y-8 md:grid-cols-2 xl:grid-cols-3">
            <BarChart title="Yeni üye" data={chart("newUsers")} />
            <BarChart title="Yorum" data={chart("reviews")} />
            <BarChart title="Forum iletisi" data={chart("posts")} />
          </div>
        </Section>
      ) : null}

      {google ? (
        <Section title="Google çağrıları (bugün)">
          {google.enabled ? (
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <p className="font-display text-3xl font-bold tabular-nums">
                {google.total.toLocaleString("tr-TR")}
                <span className="text-lg font-semibold text-muted-foreground"> / {google.dailyLimit.toLocaleString("tr-TR")}</span>
              </p>
              <p className="text-sm text-muted-foreground tabular-nums">
                {google.detailsCalls} ayrıntı, {google.textSearchCalls} arama
                {google.blockedByLimit > 0 ? `, ${google.blockedByLimit} çağrı sınır yüzünden engellendi` : ""}
              </p>
            </div>
          ) : (
            <p className="text-muted-foreground">Google kutusu kapalı; çağrı yapılmıyor.</p>
          )}
        </Section>
      ) : null}
    </>
  )
}

export default function AdminDashboardPage() {
  return (
    <>
      <PageHeader title="Pano" lead="Bekleyen işler ve son günlerin özeti." />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
        <Content />
      </Suspense>
    </>
  )
}
