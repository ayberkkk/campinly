import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ArrowLeft, Database, ExternalLink } from "lucide-react"

import { GoogleMatchPanel } from "@/components/admin/google-match-panel"
import { CampsiteEditForm } from "@/components/admin/campsite-edit-form"
import { CoverPicker, LockedFields, StatusActions } from "@/components/admin/campsite-side-panels"
import { ContentStatusBadge, StatusBadge } from "@/components/admin/status-badge"
import { requireViewer } from "@/components/admin/viewer"
import { formatDay, formatDayTime } from "@/components/forum/format"
import { CAMPSITE_SOURCE_LABEL, SUGGESTION_REJECT_REASON_LABEL, type SuggestionRejectReason } from "@/lib/admin-labels"
import { can } from "@/lib/authz"
import { getCampsiteDetail } from "@/lib/services/admin/campsites"
import { getGoogleMatchInfo } from "@/lib/services/admin/google-match"

export const metadata: Metadata = { title: "Kamp alanı düzenle" }

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4">
      <h2 className="mb-3 font-display text-base font-semibold">{title}</h2>
      {children}
    </section>
  )
}

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer("campsite.edit")
  const { id } = await params
  if (!/^[a-z0-9]{10,40}$/.test(id)) notFound()
  const c = await getCampsiteDetail(viewer, id)
  if (!c) notFound()
  const editable = c.status !== "MERGED"
  const google = editable && can(viewer, "google.match") ? await getGoogleMatchInfo(viewer, c.id) : null

  return (
    <>
      <Link href="/admin/kamplar" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Tüm kamp alanları
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 id="admin-focus" tabIndex={-1} className="font-display text-2xl font-bold break-words outline-none">
            {c.displayName}
          </h1>
          <p className="mt-0.5 font-mono text-sm text-muted-foreground">{c.slug}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <ContentStatusBadge status={c.status} />
            <StatusBadge tone="neutral" icon={Database}>{CAMPSITE_SOURCE_LABEL[c.source]}</StatusBadge>
            {c.province ? <span className="text-sm text-muted-foreground">{[c.province.name, c.district?.name].filter(Boolean).join(" / ")}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.status === "PUBLISHED" ? (
            <Link href={`/kamp/${c.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-4 text-[0.9375rem] font-semibold hover:bg-muted">
              Sitede gör <ExternalLink className="size-4" aria-hidden="true" />
              <span className="sr-only">(yeni sekmede açılır)</span>
            </Link>
          ) : null}
          <StatusActions id={c.id} status={c.status} name={c.displayName} />
        </div>
      </div>

      {c.status === "PENDING" ? (
        <p className="mb-6 rounded-lg border border-ember bg-ember/15 px-4 py-3 text-[0.9375rem]">
          Bu bir üye önerisi ve henüz yayında değil. Düzeltmeni yapıp <Link href="/admin/oneriler" className="font-semibold text-primary underline underline-offset-2">Öneriler</Link> sayfasından onaylayabilirsin.
          {c.submittedBy ? <> Öneren: <Link href={`/admin/kullanicilar/${c.submittedBy.id}`} className="font-semibold text-primary underline underline-offset-2">@{c.submittedBy.username}</Link>.</> : null}
          {c.suggestionNote ? <span className="mt-1 block text-foreground/80">Not: {c.suggestionNote}</span> : null}
        </p>
      ) : null}
      {c.status === "REJECTED" && c.rejectionReason ? <p className="mb-6 rounded-lg border bg-muted px-4 py-3 text-[0.9375rem]">Reddedilmiş öneri: {SUGGESTION_REJECT_REASON_LABEL[c.rejectionReason as SuggestionRejectReason] ?? c.rejectionReason}.</p> : null}
      {c.status === "MERGED" && c.mergedInto ? (
        <p className="mb-6 rounded-lg border bg-muted px-4 py-3 text-[0.9375rem]">
          Bu kamp alanı başka bir kayıtla birleştirildi; adresi yönlendiriliyor.{" "}
          <Link href={`/admin/kamplar/${c.mergedInto.id}`} className="font-semibold text-primary underline underline-offset-2">Kalan kayda git</Link>
        </p>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 max-w-3xl">{editable ? <CampsiteEditForm
              c={{
                id: c.id, name: c.name, kind: c.kind, description: c.description, fee: c.fee, feeNote: c.feeNote, website: c.website, phone: c.phone,
                openingHours: c.openingHours, capacity: c.capacity, address: c.address, lat: c.lat, lng: c.lng, lockedFields: c.lockedFields,
                hasWater: c.hasWater, hasElectricity: c.hasElectricity, hasShower: c.hasShower, hasToilet: c.hasToilet, petsAllowed: c.petsAllowed,
                tentsAllowed: c.tentsAllowed, caravansAllowed: c.caravansAllowed, nearSea: c.nearSea, forested: c.forested,
              }}
            /> : <p className="text-muted-foreground">Birleştirilmiş kayıt düzenlenemez.</p>}</div>
        <aside className="flex flex-col gap-4">
          <Panel title="Kilitli alanlar">
            <LockedFields id={c.id} fields={c.lockedFields} />
          </Panel>
          {editable ? (
            <Panel title="Kapak fotoğrafı">
              {c.photos.length === 0 ? <p className="text-sm text-muted-foreground">Yayında fotoğraf yok; kapak otomatik.</p> : <CoverPicker id={c.id} current={c.coverPhotoId} photos={c.photos} />}
            </Panel>
          ) : null}
          {google ? (
            <Panel title="Google eşleşmesi">
              <GoogleMatchPanel id={c.id} enabled={google.enabled} placeId={google.placeId} checkedAt={google.checkedAt} />
            </Panel>
          ) : null}
          <Panel title="Kaynak ve sayılar">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <dt className="text-muted-foreground">Kaynak</dt>
              <dd className="font-medium">{CAMPSITE_SOURCE_LABEL[c.source]}</dd>
              <dt className="text-muted-foreground">Yorum</dt>
              <dd className="tabular-nums">{c.counts.reviews}</dd>
              <dt className="text-muted-foreground">Fotoğraf</dt>
              <dd className="tabular-nums">{c.counts.photos}</dd>
              <dt className="text-muted-foreground">Kamp yaptı</dt>
              <dd className="tabular-nums">{c.counts.stays}</dd>
              <dt className="text-muted-foreground">Oluşturuldu</dt>
              <dd>{formatDay(c.createdAt)}</dd>
            </dl>
            {c.osm ? (
              <div className="mt-3 border-t pt-3 text-sm">
                <a href={c.osm.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-primary underline underline-offset-2">
                  Kaynağında düzelt (OpenStreetMap) <ExternalLink className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">(yeni sekmede açılır)</span>
                </a>
                <p className="mt-1 text-muted-foreground">Son görülme: {c.osm.lastSeenAt ? formatDayTime(c.osm.lastSeenAt) : "-"}</p>
                {c.osm.missingSince ? <p className="mt-1 font-medium text-ember-foreground">OSM’de kayıp: {formatDay(c.osm.missingSince)}’den beri</p> : null}
                {c.osm.tags ? (
                  <details className="mt-2">
                    <summary className="cursor-pointer font-medium">Ham etiketler</summary>
                    <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-2 font-mono text-xs break-words whitespace-pre-wrap">{JSON.stringify(c.osm.tags, null, 2)}</pre>
                  </details>
                ) : null}
              </div>
            ) : null}
          </Panel>
        </aside>
      </div>
    </>
  )
}

export default function CampsiteEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
      <Content params={params} />
    </Suspense>
  )
}
