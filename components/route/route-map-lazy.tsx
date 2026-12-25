"use client"

import dynamic from "next/dynamic"

import type { RouteMapProps, RouteMapViewProps } from "./route-map"

/** MapLibre ayrı parçada; yer tutucu kabın tamamını kaplar (kayma yok). */
const RouteMap = dynamic(() => import("./route-map").then((m) => m.RouteMap), {
  ssr: false,
  loading: () => <div className="size-full rounded-2xl border bg-secondary" />,
})

export type { RouteMapProps }

export function RouteMapLazy(props: RouteMapViewProps) {
  return <RouteMap {...props} />
}
