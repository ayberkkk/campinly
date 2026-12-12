import Image from "next/image"
import { Camera, Navigation, Star } from "lucide-react"

import { LogoMark } from "@/components/brand/logo"
import { CampIcon } from "@/components/icons/camp-icons"

const DOTS = "M22 40h0M48 26h0M70 52h0M96 34h0M118 60h0M150 30h0M176 54h0M204 38h0M36 78h0M62 98h0M92 84h0M128 108h0M158 88h0M190 104h0M216 80h0M50 128h0M84 136h0M112 148h0M172 138h0M204 134h0"
const FREE = "M62 74h0M140 72h0M184 76h0M100 118h0M146 134h0"

/** 1. Haritadaki nokta dili ve seçilmiş tek iğne */
function MapScene() {
  return (
    <div className="relative size-full bg-[oklch(0.91_0.05_155)]">
      <svg viewBox="0 0 240 170" preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round" strokeWidth="8" className="absolute inset-0 size-full">
        <path d={DOTS} className="stroke-primary/70" />
        <path d={FREE} className="stroke-ember" />
      </svg>
      <span className="absolute top-1/2 left-1/2 grid size-20 -translate-1/2 place-items-center rounded-full bg-card shadow-[0_10px_24px_-8px_rgb(16_38_28/0.45)]">
        <LogoMark className="size-12 text-primary" />
      </span>
    </div>
  )
}

/** 2. Kamp kartının küçüğü */
function CardScene() {
  return (
    <div className="grid size-full place-items-center bg-primary p-5">
      <div className="w-full max-w-60 -rotate-3 rounded-2xl bg-card p-4 text-foreground shadow-[0_14px_30px_-10px_rgb(0_0_0/0.5)]">
        <p className="font-display text-lg leading-tight font-semibold">Örnek kamp alanı</p>
        <div className="mt-3 flex flex-wrap gap-1.5 text-[0.8125rem] font-medium">
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-secondary px-2.5">
            <CampIcon name="water" className="size-4 text-primary" /> Su
          </span>
          <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-secondary px-2.5">
            <CampIcon name="electricity" className="size-4 text-primary" /> Elektrik
          </span>
          <span className="inline-flex h-7 items-center rounded-full bg-ember px-2.5 font-semibold text-ember-foreground">Ücretsiz</span>
        </div>
      </div>
    </div>
  )
}

/** 3. Yol tarifi uygulamaları */
function RouteScene() {
  return (
    <div className="flex size-full flex-col justify-center gap-2 bg-ember p-5 text-[0.9375rem] font-semibold text-foreground">
      {["Google Haritalar", "Apple Haritalar", "Yandex Haritalar"].map((t, i) => (
        <span key={t} style={{ marginLeft: `${i * 1.25}rem` }} className="inline-flex h-10 w-fit items-center gap-2 rounded-full bg-card pr-4 pl-3 whitespace-nowrap">
          <Navigation className="size-4 text-primary" />
          {t}
        </span>
      ))}
    </div>
  )
}

/** 4. Puan ve fotoğraf */
function ShareScene() {
  return (
    <div className="relative size-full">
      <Image src="/foto/baslangic.jpg" alt="" fill sizes="(min-width: 1024px) 270px, (min-width: 640px) 50vw, 100vw" className="object-cover" />
      <span className="absolute bottom-4 left-4 inline-flex h-11 items-center gap-1 rounded-full bg-card px-3.5">
        {[0, 1, 2, 3, 4].map((i) => (
          <Star key={i} className="size-5 fill-ember text-ember" />
        ))}
      </span>
      <span className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-primary text-primary-foreground">
        <Camera className="size-5" />
      </span>
    </div>
  )
}

/** "Nasıl çalışır" adımlarının sahneleri, sırayla. Yönetim metinleri değiştirir, sahne sırası sabittir. */
export const STEP_SCENES = [MapScene, CardScene, RouteScene, ShareScene]
