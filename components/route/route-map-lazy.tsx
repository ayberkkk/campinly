"use client"

import dynamic from "next/dynamic"

import type { RouteMapProps } from "./route-map"

/** MapLibre ayrı parçada; yer tutucu haritayla aynı yükseklikte (kayma yok). */
const RouteMap = dynamic(() => import("./route-map").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="h-[20.375rem] rounded-2xl border bg-secondary md:h-[28.375rem]" />,
})

export function RouteMapLazy(props: RouteMapProps) {
  return <RouteMap {...props} />
}
