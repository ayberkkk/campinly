"use client"

import { useState } from "react"
import Image from "next/image"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type GalleryPhoto = { id: string; url: string; width: number; height: number; caption: string | null }

/** Büyük ekranda 1 büyük + en çok 4 küçük karo; telefonda yana kaydırmalı şerit. Karoya dokununca ışık kutusu açılır. */
function tileClass(n: number, i: number): string {
  if (i >= 5) return "md:hidden"
  if (n === 1) return "md:col-span-4 md:row-span-2"
  if (n === 2) return "md:col-span-2 md:row-span-2"
  if (i === 0) return "md:col-span-2 md:row-span-2"
  if (n === 3) return "md:col-span-2"
  if (n === 4) return i === 1 ? "md:col-span-2" : "md:col-span-1"
  return "md:col-span-1"
}

export function PhotoGallery({ photos, title }: { photos: GalleryPhoto[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const n = photos.length
  const cur = open !== null ? photos[open] : null
  const go = (d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n))
  const alt = (p: GalleryPhoto, i: number) => p.caption ?? `${title} fotoğrafı ${i + 1}`

  return (
    <>
      <ul
        aria-label="Fotoğraflar"
        className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 md:h-[22rem] md:snap-none md:grid-cols-4 md:grid-rows-2 md:gap-2 md:overflow-visible md:pb-0 md:grid [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {photos.map((p, i) => (
          <li key={p.id} className={cn("relative aspect-[4/3] w-[88%] shrink-0 snap-center overflow-hidden rounded-2xl border bg-secondary sm:w-[60%] md:aspect-auto md:w-auto", tileClass(n, i))}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`${alt(p, i)}, büyüt`}
              className="group/foto absolute inset-0 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/60"
            >
              <Image
                src={p.url}
                alt=""
                fill
                sizes={n === 1 ? "(min-width: 1152px) 72rem, 100vw" : i === 0 ? "(min-width: 1152px) 36rem, 88vw" : "(min-width: 1152px) 18rem, 88vw"}
                priority={i === 0}
                className="object-cover transition-transform duration-300 ease-out-strong group-hover/foto:scale-[1.03]"
              />
              {i === 4 && n > 5 ? (
                <span className="absolute inset-0 hidden items-center justify-center bg-foreground/55 font-display text-xl font-semibold text-background md:flex">
                  +{n - 5} fotoğraf
                </span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent
          className="gap-2 p-2 sm:max-w-4xl"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") go(-1)
            if (e.key === "ArrowRight") go(1)
          }}
        >
          <DialogTitle className="sr-only">{title} fotoğrafları</DialogTitle>
          <DialogDescription className="sr-only">
            {open !== null ? `${open + 1} / ${n}` : ""}
          </DialogDescription>
          {cur ? (
            <figure className="relative">
              <Image
                src={cur.url}
                alt={alt(cur, open ?? 0)}
                width={cur.width}
                height={cur.height}
                sizes="(min-width: 1024px) 56rem, 100vw"
                className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain"
              />
              {cur.caption ? <figcaption className="px-1 pt-2 text-sm text-muted-foreground">{cur.caption}</figcaption> : null}
            </figure>
          ) : null}
          {n > 1 ? (
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => go(-1)} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 font-semibold text-primary outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]">
                <ChevronLeft aria-hidden="true" className="size-4" />
                Önceki
              </button>
              <span className="text-sm text-muted-foreground tabular-nums" aria-hidden="true">
                {open !== null ? open + 1 : 0} / {n}
              </span>
              <button type="button" onClick={() => go(1)} className="inline-flex h-11 items-center gap-1.5 rounded-lg px-3 font-semibold text-primary outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]">
                Sonraki
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  )
}
