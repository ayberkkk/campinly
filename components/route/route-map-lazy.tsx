"use client"

import dynamic from "next/dynamic"

import type { RouteMapProps } from "./route-map"

/** MapLibre ayrı parçada; yer tutucu kabın tamamını kaplar (kayma yok). */
const RouteMap = dynamic(() => import("./route-map").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="size-full rounded-2xl border bg-secondary" />,
})

export function RouteMapLazy(props: RouteMapProps & { onPick: (slug: string) => void }) {
  return <RouteMap {...props} />
}
