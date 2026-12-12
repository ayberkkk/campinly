import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowRight, Caravan, Flame, MapPinned, PawPrint, Tent, Trees, Waves, Wallet } from "lucide-react"
import { getLandingData } from "@/components/landing/data"
import { getFeaturedCamps } from "@/components/landing/featured"
import { ForumLatest, ForumLatestSkeleton } from "@/components/landing/forum-latest"
import { Faq } from "@/components/landing/sections"
import { getLandingContent } from "@/lib/services/site-content"
import { formatCount } from "@/lib/ui/campsite-format"
import { Checklist, Compare } from "./tools"

const shortcuts = [
  [Tent, "Çadır", "cadir=1"],
  [Caravan, "Karavan", "karavan=1"],
  [Waves, "Deniz kıyısı", "olanak=deniz"],
  [Trees, "Orman içi", "olanak=orman"],
  [PawPrint, "Evcil hayvan", "olanak=evcil"],
  [Wallet, "Ücretsiz", "ucret=ucretsiz"],
] as const

export function Shortcuts() {
  return (
    <nav aria-label="Kamp seçenekleri" className="shortcuts">
      {shortcuts.map(([Icon, title, query]) => (
        <Link key={title} href={`/kamp-alanlari?${query}`}><Icon />{title}</Link>
      ))}
    </nav>
  )
}

export async function CampAtlas() {
  const data = await getLandingData()
  if (!data.total) return null
  return (
    <section className="map-panel">
      <div className="inside">
        <div>
          <MapPinned size={32} color="#ffda69" />
          <h2 className="headline mt-5">Türkiye’nin kamp haritası</h2>
          <p className="mt-4 text-lg">{formatCount(data.provinceCount)} ilde {formatCount(data.total)} kamp alanı. Her nokta bir kamp yeri.</p>
          <Link href="/harita" className="sun-link">Haritayı aç <ArrowRight size={18} /></Link>
        </div>
        <div>
          <Link href="/harita" aria-label="Etkileşimli kamp haritasına git">
            <svg viewBox="-8 -8 1016 446" aria-hidden="true" className="w-full">
              <path d={data.outline} fill="#1e544e" stroke="#77a59b" strokeWidth="1.2" />
              <path d={data.bands.join("")} stroke="#a0d6c0" strokeWidth="4" strokeLinecap="round" />
              <path d={data.freePath} stroke="#ffd261" strokeWidth="5" strokeLinecap="round" />
            </svg>
          </Link>
          <div className="mt-3 flex flex-wrap justify-center gap-4 text-sm">
            <Link className="hover:underline" href="/harita?ucret=ucretsiz"><span className="text-[#ffd261]">●</span> {formatCount(data.free)} ücretsiz alan</Link>
            <span><span className="text-[#a0d6c0]">●</span> Diğer alanlar</span>
            <Link href="/yasal/veri-kaynaklari" className="underline">© OpenStreetMap katkıcıları</Link>
          </div>
        </div>
      </div>
    </section>
  )
}

export async function Suggestions() {
  const camps = await getFeaturedCamps()
  if (camps.length < 2) return null
  return (
    <section className="inside spread">
      <div>
        <h2 className="headline">Öne çıkan kamp alanları</h2>
        <p className="my-4 text-muted-foreground">İki kamp seç, ücret ve olanaklarını karşılaştır.</p>
        <div className="divide-y border-y">
          {camps.slice(0, 5).map((c, i) => (
            <Link href={`/kamp/${c.slug}`} key={c.slug} className="group flex min-h-20 items-center gap-4 py-3">
              <span className="font-mono text-lg text-primary/65">0{i+1}</span>
              <div className="flex-1"><h3 className="font-bold group-hover:underline">{c.title}</h3>
                <span className="text-sm text-muted-foreground">{c.place}</span>
              </div>
              <ArrowRight size={19} />
            </Link>
          ))}
        </div>
        <Link className="mt-5 inline-flex min-h-11 items-center gap-2 font-bold text-primary hover:underline" href="/kamp-alanlari?sirala=puan">Tüm kamp alanları <ArrowRight size={17} /></Link>
      </div>
      <Compare camps={camps} />
    </section>
  )
}

export async function Guide() {
  const { prep, forum, faq } = await getLandingContent()
  return (
    <>
      {prep.items.length > 0 && <section className="prep-band">
        <div className="inside spread">
          <div className="pack"><Image src="/foto/atlas-pack.webp" fill sizes="(max-width: 800px) 95vw, 560px" alt="" className="object-cover" /></div>
          <Checklist prep={prep} />
        </div>
      </section>}
      <section className="inside spread">
        <div className="fireside">
          <Image src="/foto/gece.jpg" alt="" fill sizes="(max-width: 800px) 95vw, 560px" className="object-cover" />
          <Flame size={30} color="#ffda69" />
          <h2 className="headline mt-4">Kamp ateşi başında</h2>
          <p className="mt-3 max-w-sm text-lg">Kampçılara soru sor, son gezini anlat ya da keşfettiğin bir yeri rehbere ekle.</p>
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-4">
            <Link href="/forum/yeni" className="sun-link">Konu aç <ArrowRight size={18} /></Link>
            <Link href="/kamp-oner" className="font-semibold underline underline-offset-4">Kamp alanı öner</Link>
          </div>
        </div>
        <Suspense fallback={<ForumLatestSkeleton c={forum} />}><ForumLatest c={forum} /></Suspense>
      </section>
      <div className="inside"><Faq c={faq} /></div>
    </>
  )
}
