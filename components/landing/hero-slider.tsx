"use client"

import { useCallback, useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import { Waymark } from "@/components/landing/waymark"
import type { LandingContent } from "@/content/landing"
import { cn } from "@/lib/utils"

const INTERVAL_MS = 7000

type Carousel = LandingContent["hero"]["carousel"]

/**
 * Açılış kahramanı: tam ekran fotoğraf kaydırıcısı. Üstündeki içerik (başlık, arama, düğmeler) `children` olarak
 * sunucuda üretilir.
 * - Geçiş: yavaş çapraz solma (opacity) + hafif Ken Burns (yalnızca transform, CSS). Süre ve çubuk aynı CSS animasyonudur:
 *   etkin noktanın ilerleme çubuğu bitince (animationend) bir sonraki slayta geçilir; böylece duraklatma tek yerden olur.
 * - Duraklar: fare üzerinde, klavye odağı içeride (focus-visible), sekme gizliyken, kullanıcı durdurunca.
 * - prefers-reduced-motion: animasyon tanımlanmaz => otomatik geçiş ve Ken Burns yok, ilk görsel sabit; düğmelerle gezilir.
 * - Erişilebilirlik: aria-roledescription="carousel", otomatik geçerken canlı bölge kapalı, durunca/elle gezince "polite".
 * - Görseller örnektir (belirli bir kamp alanı değil); etiket bunu yazar.
 */
export function HeroSlider({ c, children }: { c: Carousel; children: React.ReactNode }) {
  const slides = c.slides
  const n = slides.length
  const [pos, setPos] = useState({ index: 0, prev: -1, manual: false })
  const [userPaused, setUserPaused] = useState(false)
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const [hidden, setHidden] = useState(false)
  // İlk görsel dışındakiler sayfa yüklendikten sonra çağrılır (LCP'yi yarıştırmasın)
  const [armed, setArmed] = useState(false)

  const go = useCallback(
    (to: number, manual = true) => {
      const t = ((to % n) + n) % n
      setPos((p) => (p.index === t ? p : { index: t, prev: p.index, manual }))
      setArmed(true)
    },
    [n]
  )

  useEffect(() => {
    const onVis = () => setHidden(document.hidden)
    document.addEventListener("visibilitychange", onVis)
    onVis()
    return () => document.removeEventListener("visibilitychange", onVis)
  }, [])

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined
    const arm = () => {
      t = setTimeout(() => setArmed(true), 600)
    }
    if (document.readyState === "complete") arm()
    else window.addEventListener("load", arm, { once: true })
    return () => {
      window.removeEventListener("load", arm)
      clearTimeout(t)
    }
  }, [])

  const paused = userPaused || hover || focus || hidden
  const active = slides[pos.index]

  const btn =
    "flex size-11 items-center justify-center rounded-full border border-white/60 text-white transition-[background-color,color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-white hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-95"

  return (
    <section
      data-landing
      data-paused={paused}
      aria-roledescription="carousel"
      aria-label={c.label}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHover(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false)
      }}
      onKeyDown={(e) => {
        // Yazı alanında imleç hareketi, Alt+Sol/Sağ tarayıcı geri/ileri: kaydırıcıya karışmaz
        if (e.target instanceof HTMLInputElement || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.key === "ArrowLeft") go(pos.index - 1)
        else if (e.key === "ArrowRight") go(pos.index + 1)
      }}
      style={{ "--hero-interval": `${INTERVAL_MS}ms` } as React.CSSProperties}
      className="hero relative isolate flex h-[85svh] min-h-[35rem] flex-col text-white md:h-[calc(100svh-4.25rem)] md:max-h-[58rem] md:min-h-[36rem]"
    >
      {/* Fotoğraflar: mobilde üst %72, masaüstünde tam alan; altı koyu mürekkebe karışır */}
      <div className="absolute inset-x-0 top-0 -z-10 h-[72%] overflow-hidden md:h-full">
        {slides.map((s, i) => {
          const isActive = i === pos.index
          const render = i === 0 || armed || isActive || i === pos.prev
          return (
            <div
              key={s.src}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} / ${n}`}
              aria-hidden={!isActive}
              className={cn(
                "absolute inset-0 transition-[opacity,visibility] ease-in-out",
                // Otomatik geçiş yavaş çapraz solma; kullanıcı kendisi gezince hemen karşılık verir
                pos.manual ? "duration-500" : "duration-[1400ms]",
                isActive ? "visible opacity-100" : "invisible opacity-0"
              )}
            >
              {render ? (
                <div
                  className={cn("absolute inset-0", (isActive || i === pos.prev) && "hero-kb")}
                  style={{ transformOrigin: s.position, "--kx": s.pan[0], "--ky": s.pan[1] } as React.CSSProperties}
                >
                  <Image
                    src={s.src}
                    alt=""
                    fill
                    sizes="100vw"
                    priority={i === 0}
                    className="object-cover"
                    style={{ objectPosition: s.position }}
                  />
                </div>
              ) : null}
            </div>
          )
        })}
        <div aria-hidden="true" className="hero-scrim absolute inset-0" />
      </div>

      {/* Etiket: ihtiyaca bağlı süzülmüş listeye gider. Canlı bölge yalnızca otomatik geçiş yokken konuşur */}
      <div aria-live={paused ? "polite" : "off"} aria-atomic="true" className="pointer-events-none absolute inset-x-0 top-0 z-20">
        <div className="px-safe mx-auto max-w-6xl pt-4 md:pt-6">
          <div key={pos.index} className="hero-chip pointer-events-auto inline-flex items-stretch rounded-full bg-background text-foreground">
            <Link
              href={active.href}
              className="group/chip flex h-10 items-center gap-2 rounded-full pr-3 pl-3.5 text-[0.9375rem] font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Waymark className="h-4" />
              <CampIcon name={active.icon} className="size-[1.125rem] text-primary" />
              {active.tag}
              <ArrowRight aria-hidden="true" className="size-4 text-muted-foreground transition-transform duration-150 group-hover/chip:translate-x-0.5 group-hover/chip:text-primary" />
            </Link>
            <span className="flex items-center border-l pr-3.5 pl-3 text-[0.8125rem] text-muted-foreground">{c.example}</span>
          </div>
        </div>
      </div>

      <div className="px-safe relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end pt-20">{children}</div>

      <div className="px-safe relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-4 pt-5 pb-4 md:pb-6">
        <div role="group" aria-label={c.select} className="-ml-1 flex items-center">
          {slides.map((s, i) => (
            <button
              key={s.src}
              type="button"
              aria-label={`${i + 1} / ${n}: ${s.tag}`}
              aria-current={i === pos.index}
              onClick={() => go(i)}
              className="group/dot relative flex h-11 w-11 items-center px-1 outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-white"
            >
              <span className="relative block h-[3px] w-full overflow-hidden rounded-full bg-white/40 transition-[height] duration-150 group-hover/dot:h-[5px]">
                {i === pos.index ? (
                  <span
                    key={pos.index}
                    onAnimationEnd={(e) => {
                      if (e.target === e.currentTarget) go(pos.index + 1, false)
                    }}
                    className="hero-progress absolute inset-0 rounded-full bg-ember"
                  />
                ) : null}
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={userPaused ? c.play : c.pause}
            onClick={() => setUserPaused((v) => !v)}
            className={cn(btn, "motion-reduce:hidden")}
          >
            {userPaused ? <Play aria-hidden="true" className="size-4" /> : <Pause aria-hidden="true" className="size-4" />}
          </button>
          <button type="button" aria-label={c.prev} onClick={() => go(pos.index - 1)} className={btn}>
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <button type="button" aria-label={c.next} onClick={() => go(pos.index + 1)} className={btn}>
            <ArrowRight aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
    </section>
  )
}
