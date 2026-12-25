import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { Suspense } from "react"

import { RatingStamp } from "@/components/campsite/rating-stamp"
import { formatDay } from "@/components/forum/format"
import { HeroMap } from "@/components/landing/hero-map"
import { getLandingData } from "@/components/landing/data"
import { BadgeChip } from "@/components/profile/badge-plaque"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Skeleton } from "@/components/ui/skeleton"
import { getPublicProfile, USERNAME_RE } from "@/lib/services/profile"
import { formatCount } from "@/lib/ui/campsite-format"
import { EQUIPMENT_LABEL } from "@/lib/validation/profile"

const monthFmt = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" })

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username: raw } = await params
  const username = raw.toLowerCase()
  const p = USERNAME_RE.test(username) ? await getPublicProfile(username) : null
  if (!p) return { title: "Üye bulunamadı", robots: { index: false, follow: false } }
  return {
    title: `${p.displayName} (@${p.username})`,
    description: p.bio ? p.bio.slice(0, 160) : `${p.displayName} Campinly'de kamp deneyimlerini paylaşıyor.`,
    alternates: { canonical: `/u/${p.username}` },
    // İçeriği olmayan profil dizine girmez
    robots: p.empty ? { index: false, follow: true } : undefined,
  }
}

export default function ProfilePage({ params }: PageProps<"/u/[username]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <Profile params={params} />
    </Suspense>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="mb-3 font-display text-[1.5rem] leading-tight font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const { username: raw } = await params
  const username = raw.toLowerCase()
  if (!USERNAME_RE.test(username)) notFound()
  if (raw !== username) permanentRedirect(`/u/${username}`)
  const p = await getPublicProfile(username)
  if (!p) notFound()

  const outline = p.map.total > 0 ? (await getLandingData()).outline : ""
  const initial = p.displayName.trim().charAt(0).toLocaleUpperCase("tr") || "?"
  const stats = [
    { n: p.counts.reviews, one: "yorum" },
    { n: p.counts.photos, one: "fotoğraf" },
    { n: p.counts.topics, one: "forum konusu" },
    { n: p.counts.stayed, one: "kamp yaptığı yer" },
  ]

  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
          <Avatar className="size-20 shrink-0">
            {p.image ? <AvatarImage src={p.image} alt="" /> : null}
            <AvatarFallback className="bg-primary text-3xl font-semibold text-primary-foreground">{initial}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h1 className="text-title font-bold break-words text-primary">{p.displayName}</h1>
            <p className="mt-1 text-muted-foreground">
              @{p.username} · <time dateTime={p.joinedAt}>{monthFmt.format(new Date(p.joinedAt))}</time> tarihinden beri üye
            </p>
            {p.bio ? <p className="mt-3 max-w-[64ch] break-words whitespace-pre-line">{p.bio}</p> : null}
            {p.equipment.length > 0 ? (
              <ul aria-label="Ekipman" className="mt-3 flex flex-wrap gap-2">
                {p.equipment.map((e) => (
                  <li key={e} className="rounded-full border bg-card px-3 py-1 text-sm">
                    {EQUIPMENT_LABEL[e]}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] text-muted-foreground">
              {stats.map((s) => (
                <span key={s.one} className="whitespace-nowrap">
                  <strong className="font-semibold text-foreground tabular-nums">{formatCount(s.n)}</strong> {s.one}
                </span>
              ))}
            </p>
          </div>
        </header>

        {p.empty ? (
          <p className="mt-10 rounded-xl border border-dashed bg-card p-5 text-muted-foreground">
            {p.displayName} henüz yorum, fotoğraf ya da forum konusu paylaşmadı.
          </p>
        ) : null}

        {p.badges.length > 0 ? (
          <Section id="rozetler" title="Rozetler">
            <ul className="grid gap-3 sm:grid-cols-2">
              {p.badges.map((b) => (
                <BadgeChip key={b.code} badge={b} />
              ))}
            </ul>
          </Section>
        ) : null}

        {p.map.total > 0 ? (
          <Section id="kamplar" title="Gittiği kamplar">
            <HeroMap
              data={{ ...p.map, provinceCount: 0, topProvinces: [], outline }}
              ariaLabel={`${p.displayName} kamp yaptığı ${p.map.total} yeri haritada işaretledi`}
              // Açılış sayfasındaki sahnelenmiş giriş burada çalışmaz: harita hemen görünür
              className="[&_.land-dot]:animate-none [&_.land-fade]:animate-none [&_.land-free]:animate-none [&_.land-pin]:animate-none"
              caption={`${formatCount(p.map.total)} kamp alanı${p.map.free > 0 ? `, ${formatCount(p.map.free)} tanesi ücretsiz (sarı nokta)` : ""}. Her nokta bir alan.`}
            />
          </Section>
        ) : null}

        {p.recentReviews.length > 0 ? (
          <Section id="yorumlar" title="Son yorumlar">
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {p.recentReviews.map((r) => (
                <li key={r.id} className="relative flex items-start gap-3 p-3.5 transition-colors duration-150 hover:bg-accent/40 active:bg-accent/70">
                  <RatingStamp avg={r.overall} size="sm" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/kamp/${r.campsite.slug}#${r.excerpt ? "yorum-baslik" : "puan-baslik"}`} className="font-semibold break-words outline-none underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">
                      {r.campsite.name}
                    </Link>
                    <p className="mt-0.5 max-w-[64ch] break-words text-[0.9375rem] text-muted-foreground">{r.excerpt || "Yalnızca puan verdi."}</p>
                    <time dateTime={r.createdAt} className="mt-1 block text-sm text-muted-foreground">
                      {formatDay(r.createdAt)}
                    </time>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}

        {p.recentTopics.length > 0 ? (
          <Section id="konular" title="Son forum konuları">
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {p.recentTopics.map((t) => (
                <li key={t.id} className="relative p-3.5 transition-colors duration-150 hover:bg-accent/40 active:bg-accent/70">
                  <Link href={`/forum/${t.categorySlug}/${t.slug}`} className="font-display text-[1.0625rem] leading-snug font-semibold break-words outline-none underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset">
                    {t.title}
                  </Link>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t.categoryName} · {formatCount(t.replyCount)} yanıt · {formatDay(t.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10" aria-hidden="true">
      <div className="flex max-w-3xl gap-5">
        <Skeleton className="size-20 rounded-full" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>
  )
}
