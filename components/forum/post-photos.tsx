"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import type { PostPhoto } from "@/lib/services/forum-photos"
import { cn } from "@/lib/utils"

const nav =
  "inline-flex h-11 items-center gap-1.5 rounded-lg px-3 font-semibold text-primary outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]"

/**
 * İleti fotoğrafları: tek fotoğraf kendi oranında, birden çoğu eşit karolarla; dokununca büyür.
 * Görseller yüklenirken zaten üç boyutta üretildi; bu yüzden next/image yerine `srcset` kullanılır.
 */
export function PostPhotos({ photos, authorName }: { photos: PostPhoto[]; authorName: string }) {
  const [open, setOpen] = useState<number | null>(null)
  const n = photos.length
  if (n === 0) return null
  const cur = open !== null ? photos[open] : null
  const go = (d: number) => setOpen((i) => (i === null ? i : (i + d + n) % n))
  const alt = (i: number) => (n > 1 ? `${authorName} adlı üyenin fotoğrafı, ${i + 1} / ${n}` : `${authorName} adlı üyenin fotoğrafı`)
  return (
    <>
      <ul className={cn("mt-4 grid max-w-[68ch] gap-2", n === 1 ? "grid-cols-1" : n === 2 || n === 4 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
        {photos.map((p, i) => (
          <li key={p.id} className="min-w-0">
            <button
              type="button"
              onClick={() => setOpen(i)}
              aria-label={`${alt(i)}, büyüt`}
              className={cn(
                "block max-w-full cursor-zoom-in overflow-hidden rounded-xl bg-(--forum-ground) outline-none transition-[scale] duration-150 ease-out-strong active:scale-[0.99] focus-visible:ring-3 focus-visible:ring-ring/60",
                n > 1 && "aspect-square w-full"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- hazır WebP boyutları */}
              <img
                src={p.url}
                srcSet={`${p.thumbUrl} 320w, ${p.url} 800w, ${p.largeUrl} 1600w`}
                sizes={n === 1 ? "(min-width: 640px) 36rem, 90vw" : "(min-width: 640px) 13rem, 45vw"}
                width={p.width}
                height={p.height}
                alt=""
                loading="lazy"
                decoding="async"
                className={n === 1 ? "h-auto max-h-[28rem] w-auto max-w-full" : "size-full object-cover"}
              />
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent
          className="gap-2 p-2 sm:max-w-4xl"
          onKeyDown={(e) => {
            if (n > 1 && e.key === "ArrowLeft") go(-1)
            if (n > 1 && e.key === "ArrowRight") go(1)
          }}
        >
          <DialogTitle className="sr-only">{authorName} adlı üyenin fotoğrafları</DialogTitle>
          <DialogDescription className="sr-only">{open !== null ? `${open + 1} / ${n}` : ""}</DialogDescription>
          {cur ? (
            // eslint-disable-next-line @next/next/no-img-element -- hazır WebP
            <img src={cur.largeUrl} alt={alt(open ?? 0)} width={cur.width} height={cur.height} className="mx-auto h-auto max-h-[78dvh] w-auto max-w-full rounded-lg object-contain" />
          ) : null}
          {n > 1 ? (
            <div className="flex items-center justify-between gap-2">
              <button type="button" onClick={() => go(-1)} className={nav}>
                <ChevronLeft aria-hidden="true" className="size-4" />
                Önceki
              </button>
              <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
                {(open ?? 0) + 1} / {n}
              </p>
              <button type="button" onClick={() => go(1)} className={nav}>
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
