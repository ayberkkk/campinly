import Link from "next/link"

import type { UserContributionCounts } from "@/lib/services/campsites"
import type { VisitedMap } from "@/lib/services/profile"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { buttonVariants } from "@/components/ui/button"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

const COUNTS: { key: keyof UserContributionCounts; label: string; href?: string }[] = [
  { key: "stayed", label: "Kamp yaptığın yer", href: "/hesap/kamp-yaptiklarim" },
  { key: "favorites", label: "Favori", href: "/hesap/favoriler" },
  { key: "reviews", label: "Yorum" },
  { key: "photos", label: "Fotoğraf" },
  { key: "topics", label: "Forum konusu" },
  { key: "posts", label: "Forum iletisi" },
]

const monthFmt = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" })

/**
 * Hesabın kahramanı: kampçının kendi haritası. Her sarı nokta "burada kamp yaptım" dediği bir yer;
 * hiç yoksa harita boş durur ve ilk yeri işaretlemeye çağırır. Sayılar kartın alt şeridinde.
 */
export function CamperCard({
  displayName,
  username,
  roleLabel,
  joinedAt,
  photo,
  initial,
  counts,
  map,
  outline,
}: {
  displayName: string
  username: string
  /** Yalnızca ekip üyelerinde. */
  roleLabel: string | null
  joinedAt: Date
  photo: string | null
  initial: string
  counts: UserContributionCounts
  map: VisitedMap
  outline: string
}) {
  const visited = map.total > 0
  return (
    <section aria-labelledby="kampci-ad" className="overflow-hidden rounded-3xl bg-primary text-primary-foreground">
      <div className="grid gap-x-8 gap-y-6 p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:items-center">
        <div className="min-w-0">
          <div className="flex items-center gap-4 md:block">
            <Avatar className="size-20 shrink-0 md:size-24">
              {photo ? <AvatarImage src={photo} alt="" /> : null}
              <AvatarFallback className="bg-ember font-display text-4xl font-bold text-ember-foreground">{initial}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 md:mt-4">
              <h2 id="kampci-ad" className="font-display text-[1.75rem] leading-[1.1] font-bold break-words">
                {displayName}
              </h2>
              <p className="mt-1 break-words text-primary-foreground/85">@{username}</p>
            </div>
          </div>
          <p className="mt-3 text-[0.9375rem] text-primary-foreground/85">
            {roleLabel ? `${roleLabel}, ` : null}
            <time dateTime={joinedAt.toISOString()}>{monthFmt.format(joinedAt)}</time> tarihinden beri üye
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <a href="#profil" className={cn(buttonVariants({ variant: "ember" }), "rounded-full")}>
              Profili düzenle
            </a>
            <Link href={`/u/${username}`} className={cn(buttonVariants({ variant: "ghost" }), "rounded-full bg-primary-foreground/12 hover:bg-primary-foreground/20 hover:text-primary-foreground")}>
              Herkese açık profilin
            </Link>
          </div>
        </div>

        <figure className="min-w-0">
          <svg
            viewBox="0 0 1000 430"
            role="img"
            aria-label={visited ? `Kamp yaptığın ${map.total} yer Türkiye haritasında` : "Henüz işaretsiz Türkiye haritası"}
            className="aspect-[1000/430] w-full overflow-visible"
          >
            {outline ? <path d={outline} fill="oklch(0.49 0.095 156)" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" /> : null}
            {/* Koyu halka, yan yana düşen noktaları ayırır */}
            <path d={map.bands.join("")} fill="none" stroke="var(--primary)" strokeWidth="30" strokeLinecap="round" />
            <path d={map.bands.join("")} fill="none" stroke="var(--ember)" strokeWidth="20" strokeLinecap="round" />
          </svg>
          <figcaption className="mt-3 text-[0.9375rem] text-primary-foreground/85">
            {visited ? (
              "Her sarı nokta kamp yaptığın bir yer."
            ) : (
              <>
                Haritan henüz boş. Gittiğin bir alanı aç, “Burada kamp yaptım”a dokun.{" "}
                <Link href="/harita" className="font-semibold text-primary-foreground underline underline-offset-4">
                  Haritada bul
                </Link>
              </>
            )}
          </figcaption>
        </figure>
      </div>

      <dl className="grid grid-cols-3 gap-y-1 bg-[oklch(0.345_0.08_156)] p-2 sm:p-4 md:grid-cols-6">
        {COUNTS.map((c) => (
          <div key={c.key} className={cn("relative flex flex-col-reverse justify-end rounded-2xl px-3 py-2.5", c.href && "transition-colors duration-150 hover:bg-primary-foreground/10 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ember")}>
            <dt className="text-[0.8125rem] leading-tight text-primary-foreground/85">
              {c.href ? (
                <Link href={c.href} className="underline decoration-primary-foreground/40 underline-offset-4 outline-none after:absolute after:inset-0">
                  {c.label}
                </Link>
              ) : (
                c.label
              )}
            </dt>
            <dd className="font-display text-2xl leading-tight font-bold tabular-nums">{formatCount(counts[c.key])}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
