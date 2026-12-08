"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"

import { CampArt } from "@/components/campsite/camp-art"
import type { CampsiteKind, FeeKind } from "@/lib/ui/campsite-types"

const MiniMap = dynamic(() => import("@/components/campsite/mini-map").then((m) => m.MiniMap), {
  ssr: false,
  loading: () => <div className="h-60 rounded-xl border bg-secondary" />,
})

type Props = { id: string; slug: string; name: string; kind: CampsiteKind; fee: FeeKind; rating: number | null; lat: number; lng: number }

/** MapLibre (~1 MB) yalnızca mini harita görünüme yaklaşınca indirilir. Yer tutucu aynı yükseklikte (kayma yok). */
export function MiniMapLazy(props: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true)
          io.disconnect()
        }
      },
      { rootMargin: "300px" }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div ref={ref}>
      {near ? (
        <MiniMap {...props} />
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <CampArt seed={props.slug} kind={props.kind} className="h-60" />
          <div className="h-[2.375rem] border-t bg-card" />
        </div>
      )}
    </div>
  )
}
