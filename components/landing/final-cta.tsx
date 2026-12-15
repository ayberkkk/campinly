"use client"

import Image from "next/image"
import Link from "next/link"
import { useState } from "react"

import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"
import { cn } from "@/lib/utils"

/** Sorunun cevapları: her biri süzülmüş listeye gider. Görseller örnektir. */
const ANSWERS = [
  { label: "Yıldızların altında", href: "/kamp-alanlari?cadir=1", src: "/foto/gece.jpg", position: "62% 70%" },
  { label: "Deniz kıyısında", href: "/kamp-alanlari?olanak=deniz", src: "/foto/hero.jpg", position: "50% 55%" },
  { label: "Ormanın içinde", href: "/kamp-alanlari?olanak=orman", src: "/foto/il/giresun.jpg", position: "50% 50%" },
]

/** Kapanış: "Bir sonraki kampın nerede?" sorusuna üç büyük cevap. Üstüne gelinen ya da odaklanan cevabın fotoğrafı arkada belirir. */
export function FinalCta({ c }: { c: LandingContent["finalCta"] }) {
  const [active, setActive] = useState(0)
  return (
    <section aria-labelledby="son-baslik" className="relative isolate overflow-hidden bg-[#0e1a16] text-white">
      {ANSWERS.map((a, i) => (
        <Image key={a.src} src={a.src} alt="" fill sizes="100vw" style={{ objectPosition: a.position }} className={cn(
            "object-cover transition-opacity",
            // Gelen görsel üstte belirir; giden, geçiş bitene kadar altta dolu kalır (arada koyu zemin görünmez)
            i === active ? "-z-15 opacity-100 duration-500 ease-out" : "-z-20 opacity-0 delay-500 duration-0"
          )} />
      ))}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/60 to-black/25" />
      <div className="px-safe mx-auto flex min-h-[36rem] max-w-6xl flex-col justify-center py-16 md:min-h-[42rem] md:py-24">
        <h2 id="son-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <ul className="mt-5 flex flex-col items-start md:mt-7">
          {ANSWERS.map((a, i) => (
            <li key={a.href}>
              <Link
                href={a.href}
                onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
                onFocus={() => setActive(i)}
                className={cn(
                  "inline-block rounded-lg py-1.5 font-display text-[clamp(2.375rem,1.2rem+5vw,5.25rem)] leading-[1.06] font-bold tracking-[-0.03em] underline decoration-[0.06em] underline-offset-[0.12em] outline-none transition-[color,text-decoration-color] duration-200 focus-visible:ring-3 focus-visible:ring-ember",
                  i === active ? "text-white decoration-ember" : "text-white decoration-transparent md:text-white/60"
                )}
              >
                {a.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-9 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6">
          <Link href={c.button.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full rounded-full sm:w-auto sm:px-7" })}>
            {c.button.label}
          </Link>
          <p className="max-w-[40ch] text-white/90">{c.body}</p>
        </div>
      </div>
    </section>
  )
}
