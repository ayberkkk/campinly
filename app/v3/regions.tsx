"use client"

import Image from "next/image"
import Link from "next/link"
import { useRef, useState } from "react"
import { ArrowLeft, ArrowRight, ArrowUpRight } from "lucide-react"

const provinces = [
  ["bolu", "Bolu", "Batı Karadeniz"],
  ["van", "Van", "Doğu Anadolu"],
  ["mersin", "Mersin", "Akdeniz"],
  ["aydin", "Aydın", "Ege"],
  ["trabzon", "Trabzon", "Doğu Karadeniz"],
  ["nevsehir", "Nevşehir", "İç Anadolu"],
  ["burdur", "Burdur", "Göller Yöresi"],
  ["sakarya", "Sakarya", "Marmara"],
]

export function Regions() {
  const track = useRef<HTMLDivElement>(null)
  const [start, setStart] = useState(true)
  const [end, setEnd] = useState(false)
  function move(step: number) {
    const el = track.current
    if (!el) return
    const cards = Array.from(el.children) as HTMLElement[]
    const offsets = cards.map(card => card.offsetLeft - cards[0].offsetLeft)
    const next = step > 0 ? offsets.find(x => x > el.scrollLeft + 2) : offsets.reverse().find(x => x < el.scrollLeft - 2)
    el.scrollTo({ left: next ?? 0 })
  }

  return (
    <section className="regions" aria-label="İllere göre kamp alanları">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-2xl font-bold tracking-tight sm:text-4xl">İllere göre keşfet</h2>
        <button aria-label="Önceki il" disabled={start} onClick={() => move(-1)}><ArrowLeft /></button>
        <button aria-label="Sonraki il" disabled={end} onClick={() => move(1)}><ArrowRight /></button>
      </div>
      <div className="rail" ref={track} onScroll={({currentTarget: el}) => {
        setStart(el.scrollLeft < 2)
        setEnd(el.scrollWidth - el.clientWidth - el.scrollLeft < 2)
      }}>
        {provinces.map(([slug, name, region]) => (
          <Link key={slug} href={`/kamp-alanlari/${slug}`}>
            <Image src={`/foto/il/${slug}.jpg`} alt="" fill sizes="(max-width: 700px) 80vw, 420px" className="object-cover" />
            <div><small>{region}</small><h3>{name}</h3></div>
            <ArrowUpRight />
          </Link>
        ))}
      </div>
    </section>
  )
}
