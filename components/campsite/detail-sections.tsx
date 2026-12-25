import Link from "next/link"
import { Suspense } from "react"
import { ArrowRight, Camera, Check, CircleHelp, ExternalLink, Minus, Phone } from "lucide-react"

import { PhotoGallery, type GalleryPhoto } from "@/components/campsite/photo-gallery"
import { QuickRate } from "@/components/campsite/quick-rate"
import { OwnerLine } from "@/components/campsite/owner-line"
import { RatingStamp } from "@/components/campsite/rating-stamp"
import { ReplyActions, ReviewActions } from "@/components/campsite/review-social"
import { HelpfulCount } from "@/components/campsite/review-social-buttons"
import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { buttonVariants } from "@/components/ui/button"
import { formatOpenMonths } from "@/lib/open-months"
import { AMENITY_META, AMENITY_ORDER, formatCount, formatRating, placeLabel } from "@/lib/ui/campsite-format"
import type { CampsiteDetail, CampsiteReview, CampsiteReviewReply } from "@/lib/ui/campsite-types"
import { AuthorName } from "@/components/profile/author-link"
import { campTitle } from "@/lib/ui/display-name"
import { reviewSearchLinks } from "@/lib/ui/directions"
import { safeHttpUrl } from "@/lib/url"
import { cn } from "@/lib/utils"

const dateFmt = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric" })
const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric" })

const STAY_LABEL: Record<string, string> = {
  TENT: "Çadırla",
  CARAVAN: "Karavanla",
  ROOFTOP: "Çatı çadırıyla",
  CAR: "Araçta",
  OTHER: "Başka şekilde",
}

export function SectionHeading({ id, children, aside }: { id: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-3">
      <h2 id={id} className="font-display text-[1.5rem] leading-tight font-semibold">
        {children}
      </h2>
      {aside}
    </div>
  )
}

/** Galeri satırı yoksa ama kapak fotoğrafı varsa (resmî/yönetici kapağı) onu tek fotoğraf olarak göster. */
function detailPhotos(c: CampsiteDetail): GalleryPhoto[] {
  if (c.photos.length) return c.photos
  return c.coverPhotoUrl ? [{ id: "cover", url: c.coverPhotoUrl, width: 1600, height: 1200, caption: null }] : []
}

/** Fotoğraf galerisi: yalnızca fotoğraf varsa çizilir; yoksa hiç yer kaplamaz (davet satırı için PhotoInvite). */
export function PhotoArea({ c }: { c: CampsiteDetail }) {
  const photos = detailPhotos(c)
  if (photos.length === 0) return null
  return (
    <div className="mb-8">
      <PhotoGallery photos={photos} title={campTitle(c).title} />
      {c.source === "OFFICIAL" ? <p className="mt-1 text-sm text-muted-foreground">Fotoğraflar: resmî kurum kaydı (kamp alanı yönetimi).</p> : null}
      <Link href={`/kamp/${c.slug}/fotograf`} className="prose-link mt-1 inline-flex min-h-11 items-center gap-2">
        <Camera aria-hidden="true" className="size-4" />
        Fotoğraf ekle
      </Link>
    </div>
  )
}

/** Fotoğraf yokken ince davet satırı (olanaklardan sonra): boş kutu yerine tek dokunuşluk çağrı. */
export function PhotoInvite({ c }: { c: CampsiteDetail }) {
  if (detailPhotos(c).length > 0) return null
  return (
    <Link
      href={`/kamp/${c.slug}/fotograf`}
      className="group/davet flex min-h-16 items-center gap-3.5 rounded-xl border border-dashed p-3 outline-none transition-[background-color,border-color,transform,translate,scale] duration-150 ease-out-strong hover:border-primary/50 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.99] active:bg-accent/60"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
        <Camera aria-hidden="true" className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg leading-tight font-semibold">İlk fotoğrafı sen ekle</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">Bu alanı gördüysen bir kare paylaş; sonraki kampçılar yola çıkmadan görsün.</span>
      </span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-[transform,translate,scale,color] duration-150 ease-out-strong group-hover/davet:translate-x-0.5 group-hover/davet:text-primary" />
    </Link>
  )
}

const SUBS = [
  ["cleanliness", "Temizlik"],
  ["quiet", "Sessizlik"],
  ["safety", "Güvenlik"],
  ["scenery", "Manzara"],
  ["access", "Ulaşım"],
] as const

/** Cetvel çentikli çubuk: 5 eşit bölme (harita ölçeği gibi). */
function Ruler({ value, max, label }: { value: number | null; max: number; label: string }) {
  return (
    <div
      role="img"
      aria-label={label}
      className="relative h-3 overflow-hidden rounded-full bg-muted"
    >
      {value !== null ? <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%` }} /> : null}
      <span
        aria-hidden="true"
        className="absolute inset-0 opacity-60"
        style={{ backgroundImage: "repeating-linear-gradient(90deg, transparent 0 calc(20% - 1.5px), var(--background) calc(20% - 1.5px) 20%)" }}
      />
    </div>
  )
}

/** Adı olan kamplarda Google ve Yandex'teki kaydına bağlantı: oradaki yorumlar orada okunur, buraya kopyalanmaz. */
function ElsewhereReviews({ c }: { c: CampsiteDetail }) {
  const { title, unnamed } = campTitle(c)
  if (unnamed) return null
  const links = reviewSearchLinks({ lat: c.lat, lng: c.lng, name: title, place: placeLabel(c) || undefined })
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-1 text-[0.9375rem] text-muted-foreground">
      <span>Başka sitelerdeki yorumlar:</span>
      <span className="inline-flex flex-wrap items-center gap-x-3">
        {links.map((l) => (
          <a key={l.id} href={l.href} target="_blank" rel="noopener noreferrer" className="prose-link inline-flex min-h-11 items-center gap-1 px-1">
            {l.label}
            <ExternalLink aria-hidden="true" className="size-3.5" />
            <span className="sr-only"> (yeni sekmede açılır)</span>
          </a>
        ))}
      </span>
    </p>
  )
}

export function RatingSection({ c }: { c: CampsiteDetail }) {
  const hist = c.ratingHistogram
  const total = hist.reduce((a, b) => a + b, 0)
  const hasSubs = SUBS.some(([k]) => c.subRatings[k] !== null)
  return (
    <section aria-labelledby="puan-baslik">
      <SectionHeading id="puan-baslik">Kampçıların puanı</SectionHeading>
      {c.ratingAvg === null || c.ratingCount === 0 ? (
        <div className="flex items-center gap-4 rounded-2xl border border-dashed p-5">
          <RatingStamp avg={null} count={0} size="lg" />
          <div>
            <p className="font-display text-lg font-semibold">Henüz puan yok</p>
            <p className="mt-1 text-muted-foreground">Buraya gidenler puan verdiğinde burada özet ve alt puanlar görünecek.</p>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 rounded-2xl border bg-card p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-10">
          <div className="flex items-center gap-4 sm:flex-col sm:justify-center">
            <RatingStamp avg={c.ratingAvg} count={c.ratingCount} size="lg" />
            <p className="text-sm text-muted-foreground sm:text-center">
              {formatCount(c.writtenReviewCount)} yorum
              <br />
              {formatCount(c.stayCount)} kişi kaldı
            </p>
          </div>
          <div className="grid min-w-0 gap-x-10 gap-y-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-display text-lg font-semibold">Puan dağılımı</h3>
              <ul className="flex flex-col gap-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const n = hist[star - 1]
                  return (
                    <li key={star} className="grid grid-cols-[3.25rem_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                      <span className="font-medium whitespace-nowrap tabular-nums">{star} puan</span>
                      <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full rounded-full bg-ember" style={{ width: total ? `${(n / total) * 100}%` : 0 }} />
                      </span>
                      <span className="text-right text-muted-foreground tabular-nums">{formatCount(n)}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
            {hasSubs ? (
              <div>
                <h3 className="mb-2 font-display text-lg font-semibold">Ayrıntılı puanlar</h3>
                <ul className="flex flex-col gap-2.5">
                  {SUBS.map(([key, label]) => {
                    const v = c.subRatings[key]
                    return (
                      <li key={key}>
                        <div className="mb-1 flex items-baseline justify-between text-sm">
                          <span>{label}</span>
                          <span className="font-semibold tabular-nums">{v === null ? <span className="font-normal text-muted-foreground">yeterli puan yok</span> : formatRating(v)}</span>
                        </div>
                        <Ruler value={v} max={5} label={v === null ? `${label}: yeterli puan yok` : `${label}: ${formatRating(v)} / 5`} />
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      )}
      <Suspense fallback={null}>
        <QuickRate id={c.id} slug={c.slug} />
      </Suspense>
      <ElsewhereReviews c={c} />
    </section>
  )
}

export function AmenitiesSection({ c }: { c: CampsiteDetail }) {
  const base = AMENITY_ORDER.map((a) => ({ key: a, label: AMENITY_META[a].label, icon: AMENITY_ICON[a], value: c.amenities[a] }))
  const extra = [
    { key: "tents", label: "Çadır", icon: "tent" as const, value: c.tentsAllowed },
    { key: "caravans", label: "Karavan", icon: "caravan" as const, value: c.caravansAllowed },
  ]
  // Doğa özellikleri (deniz, orman) haritadan hesaplanır; üyeden istenmez.
  const missing = [c.amenities.water, c.amenities.electricity, c.amenities.shower, c.amenities.toilet, c.amenities.pets, c.tentsAllowed, c.caravansAllowed].filter((v) => v === null).length + (c.fee === "UNKNOWN" ? 1 : 0)
  return (
    <section aria-labelledby="olanak-baslik">
      <SectionHeading id="olanak-baslik">Olanaklar</SectionHeading>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {[...base, ...extra].map((a) => {
          const state = a.value === true ? "Var" : a.value === false ? "Yok" : "Bilinmiyor"
          const StateIcon = a.value === true ? Check : a.value === false ? Minus : CircleHelp
          return (
            <li key={a.key} className={cn("flex items-center gap-3 rounded-xl border p-3", a.value === true ? "bg-card" : a.value === false ? "bg-muted/40" : "border-dashed bg-transparent")}>
              <span
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-full",
                  a.value === true ? "bg-secondary text-primary" : "bg-muted text-muted-foreground"
                )}
              >
                <CampIcon name={a.icon} className="size-5" />
              </span>
              <span className="min-w-0">
                <span className={cn("block font-medium", a.value !== true && "text-muted-foreground")}>{a.label}</span>
                <span className={cn("flex items-center gap-1 text-sm", a.value === true ? "font-semibold text-primary" : "text-muted-foreground")}>
                  <StateIcon aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={a.value === true ? 3 : 2} />
                  {state}
                </span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        “Bilinmiyor”, bu bilginin henüz kimse tarafından girilmediği anlamına gelir; “yok” demek değildir.
      </p>
      <div className="mt-4 flex flex-col gap-3 rounded-xl bg-secondary/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <p className="font-display text-lg leading-tight font-semibold">{missing > 0 ? "Buraya gittin mi?" : "Yanlış bir bilgi mi var?"}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {missing > 0 ? "Suyu, elektriği, ücreti biliyorsan işaretle; sonraki kampçı yola çıkmadan öğrensin." : "Değişen bir şey gördüysen bildir, kontrol edip düzeltelim."}
          </p>
        </div>
        <Link href={`/kamp/${c.slug}/bilgi`} className={buttonVariants({ size: "lg", className: "w-full shrink-0 sm:w-auto" })}>
          {missing > 0 ? "Bilgiyi tamamla" : "Düzeltme gönder"}
        </Link>
      </div>
      <OwnerLine slug={c.slug} verifiedOwner={c.verifiedOwner} />
    </section>
  )
}

export function InfoCard({ c }: { c: CampsiteDetail }) {
  const rows: { label: string; value: React.ReactNode }[] = []
  if (c.address) rows.push({ label: "Adres", value: c.address })
  if (c.phone) rows.push({ label: "Telefon", value: <a className="prose-link inline-flex min-h-11 items-center gap-1.5" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}><Phone aria-hidden="true" className="size-4" />{c.phone}</a> })
  if (c.website) {
    const href = safeHttpUrl(c.website)
    const host = href ? new URL(href).hostname.replace(/^www./, "") : c.website
    rows.push({
      label: "Web sitesi",
      value: !href ? (
        <span className="break-all">{c.website}</span>
      ) : (
        <a className="prose-link inline-flex min-h-11 items-center gap-1.5 break-all" href={href} target="_blank" rel="nofollow noopener noreferrer">
          {host}
          <ExternalLink aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
      ),
    })
  }
  if (c.openingHours) rows.push({ label: "Açık olduğu zamanlar", value: <span className="font-mono text-sm">{c.openingHours}</span> })
  const openMonths = formatOpenMonths(c.openMonths)
  if (openMonths) rows.push({ label: "Açık olduğu aylar", value: openMonths })
  if (c.capacity) rows.push({ label: "Kapasite", value: `${formatCount(c.capacity)} kişi / birim` })
  if (c.feeNote) rows.push({ label: "Ücret notu", value: c.feeNote })
  return (
    <section aria-labelledby="bilgi-baslik" className="rounded-xl border bg-card p-4">
      <h2 id="bilgi-baslik" className="font-display text-lg font-semibold">
        İletişim ve bilgi
      </h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Bu alan için iletişim bilgisi eklenmemiş.</p>
      ) : (
        <dl className="mt-2 divide-y">
          {rows.map((r) => (
            <div key={r.label} className="grid gap-0.5 py-2.5">
              <dt className="text-sm text-muted-foreground">{r.label}</dt>
              <dd className="min-w-0">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("tr") || "?"
}

function ReplyItem({ x }: { x: CampsiteReviewReply }) {
  const name = x.author.displayName || x.author.username
  return (
    <li className="flex gap-2.5">
      <Avatar className="size-7">
        {x.author.image ? <AvatarImage src={x.author.image} alt="" /> : null}
        <AvatarFallback className="bg-muted text-xs font-semibold">{initialOf(name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <AuthorName username={x.author.username} name={name} className="font-semibold" />{" "}
          <span className="text-muted-foreground">
            · <time dateTime={new Date(x.createdAt).toISOString()}>{dayFmt.format(new Date(x.createdAt))}</time>
          </span>
        </p>
        <p className="mt-0.5 max-w-[64ch] whitespace-pre-line break-words text-[0.9375rem]">{x.body}</p>
        <Suspense fallback={null}>
          <ReplyActions replyId={x.id} authorId={x.authorId} />
        </Suspense>
      </div>
    </li>
  )
}

function ReviewItem({ r, slug, pageReviewIds }: { r: CampsiteReview; slug: string; pageReviewIds: string[] }) {
  const name = r.author.displayName || r.author.username
  const visited = r.visitedOn ? dateFmt.format(new Date(r.visitedOn)) : null
  return (
    <li className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3">
        <Avatar className="size-10">
          {r.author.image ? <AvatarImage src={r.author.image} alt="" /> : null}
          <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">{initialOf(name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">
            <AuthorName username={r.author.username} name={name} />
          </p>
          <p className="text-sm text-muted-foreground">
            {[r.stayType ? (STAY_LABEL[r.stayType] ?? null) : null, visited ? `${visited} ziyareti` : `${dayFmt.format(new Date(r.createdAt))} tarihli yorum`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <RatingStamp avg={r.overall} count={undefined} size="sm" />
      </div>
      <p className="mt-3 max-w-[68ch] whitespace-pre-line break-words">{r.body}</p>
      <div className="mt-2">
        <Suspense fallback={<HelpfulCount count={r.helpfulCount} />}>
          <ReviewActions review={{ id: r.id, authorId: r.authorId, helpfulCount: r.helpfulCount, authorName: name }} pageReviewIds={pageReviewIds} slug={slug} />
        </Suspense>
      </div>
      {r.replies.length > 0 ? (
        <div className="mt-3 border-l-2 border-primary/20 pl-3">
          <h4 className="sr-only">Yanıtlar</h4>
          <ul className="flex flex-col gap-3">
            {r.replies.map((x) => (
              <ReplyItem key={x.id} x={x} />
            ))}
          </ul>
          {r.replyCount > r.replies.length ? (
            <p className="mt-2 text-sm text-muted-foreground">ve {formatCount(r.replyCount - r.replies.length)} yanıt daha</p>
          ) : null}
        </div>
      ) : null}
    </li>
  )
}

function WriteReviewLink({ slug, className }: { slug: string; className?: string }) {
  return (
    <Link href={`/kamp/${slug}/yorum`} className={cn(buttonVariants({ size: "lg", className: "w-full sm:w-auto" }), className)}>
      Yorum yaz
    </Link>
  )
}

export function ReviewsSection({ c }: { c: CampsiteDetail }) {
  const pageReviewIds = c.recentReviews.map((r) => r.id)
  const ratingOnly = c.reviewCount - c.writtenReviewCount
  return (
    <section aria-labelledby="yorum-baslik">
      <SectionHeading id="yorum-baslik" aside={c.writtenReviewCount > 0 ? <span className="text-sm text-muted-foreground tabular-nums">{formatCount(c.writtenReviewCount)} yorum</span> : null}>
        Son yorumlar
      </SectionHeading>
      {c.recentReviews.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-6">
          <p className="font-display text-lg font-semibold">Henüz yorum yok</p>
          <p className="mt-1 max-w-[52ch] text-muted-foreground">Buraya gittiysen ilk yorumu sen yaz; sonraki kampçılar için çok işe yarar.</p>
          <WriteReviewLink slug={c.slug} className="mt-4" />
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {c.recentReviews.map((r) => (
            <ReviewItem key={r.id} r={r} slug={c.slug} pageReviewIds={pageReviewIds} />
          ))}
        </ul>
      )}
      {ratingOnly > 0 ? <p className="mt-3 text-sm text-muted-foreground">+{formatCount(ratingOnly)} kişi yalnızca puan verdi.</p> : null}
      {c.recentReviews.length > 0 ? <WriteReviewLink slug={c.slug} className="mt-4" /> : null}
    </section>
  )
}

export function TopicsSection({ c }: { c: CampsiteDetail }) {
  const newTopic = (
    <Link href={`/forum/yeni?kamp=${encodeURIComponent(c.slug)}`} className={cn(buttonVariants({ variant: c.relatedTopics.length ? "outline" : "default", size: "lg", className: "w-full sm:w-auto" }))}>
      Bu alan hakkında konu aç
    </Link>
  )
  return (
    <section aria-labelledby="forum-baslik">
      <SectionHeading id="forum-baslik">Forumda bu alan</SectionHeading>
      {c.relatedTopics.length === 0 ? (
        <div className="rounded-2xl border border-dashed p-6">
          <p className="font-display text-lg font-semibold">Bu alan hakkında henüz konu yok</p>
          <p className="mt-1 max-w-[52ch] text-muted-foreground">Yol durumu, yer önerisi ya da bir sorun varsa forumda sor; diğer kampçılar yanıtlasın.</p>
          <div className="mt-4">{newTopic}</div>
        </div>
      ) : (
        <>
          <ul className="divide-y rounded-xl border bg-card">
            {c.relatedTopics.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/forum/${t.categorySlug}/${t.slug}`}
                  className="flex min-h-14 items-center justify-between gap-3 p-3.5 outline-none hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span className="min-w-0 font-medium break-words">{t.title}</span>
                  <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{formatCount(t.postCount)} ileti</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3">{newTopic}</div>
        </>
      )}
    </section>
  )
}

function osmEditUrl(osmUrl: string): string | null {
  const m = /openstreetmap\.org\/(node|way|relation)\/(\d+)/.exec(osmUrl)
  return m ? `https://www.openstreetmap.org/edit?${m[1]}=${m[2]}` : null
}

export function SourceNote({ c }: { c: CampsiteDetail }) {
  const edit = c.osmUrl ? osmEditUrl(c.osmUrl) : null
  const updated = dayFmt.format(new Date(c.updatedAt))
  const link = "prose-link"
  return (
    <aside aria-label="Veri kaynağı" className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
      {c.source === "OSM" ? (
        <p>
          Bu kayıt{" "}
          <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            © OpenStreetMap katkıcıları
            <span className="sr-only"> (yeni sekmede açılır)</span>
          </a>{" "}
          verisine dayanır (ODbL).
        </p>
      ) : c.source === "OFFICIAL" ? (
        <p>Bu kayıt resmî kurum verisinden alınmıştır.</p>
      ) : (
        <p>Bu kayıt Campinly kullanıcılarının katkısıyla eklenmiştir.</p>
      )}
      <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span>Son güncelleme: {updated}</span>
        <Link className={cn(link, "inline-flex min-h-9 items-center")} href={`/kamp/${c.slug}/bilgi`}>
          Yanlış ya da eksik bilgiyi bildir
        </Link>
        {c.osmUrl ? (
          <a className={cn(link, "inline-flex min-h-9 items-center gap-1")} href={c.osmUrl} target="_blank" rel="noopener noreferrer">
            OSM&apos;de gör<span className="sr-only"> (yeni sekmede açılır)</span>
          </a>
        ) : null}
        {edit ? (
          <a className={cn(link, "inline-flex min-h-9 items-center gap-1")} href={edit} target="_blank" rel="noopener noreferrer">
            OSM&apos;de düzenle<span className="sr-only"> (yeni sekmede açılır)</span>
          </a>
        ) : null}
      </p>
    </aside>
  )
}

export function Breadcrumb({ c }: { c: CampsiteDetail }) {
  const sep = <span aria-hidden="true" className="text-muted-foreground/60">/</span>
  return (
    <nav aria-label="Konum yolu">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        <li>
          <Link href="/kamp-alanlari" className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
            Kamp alanları
          </Link>
        </li>
        {c.province ? (
          <>
            <li>{sep}</li>
            <li>
              <Link href={`/kamp-alanlari/${c.province.slug}`} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {c.province.name}
              </Link>
            </li>
          </>
        ) : null}
        {c.province && c.district ? (
          <>
            <li>{sep}</li>
            <li>
              <Link href={`/kamp-alanlari/${c.province.slug}/${c.district.slug}`} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {c.district.name}
              </Link>
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  )
}

