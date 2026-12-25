"use client"

import { createContext, useContext } from "react"

import type { RouteDay } from "@/lib/services/route-days"

/** Sunucuda hesaplanan harita ek verisi; sonuç bileşenlerinin içinden geçirmeden haritaya ulaşır. */
export type RouteMapData = {
  /** 100 km'lik hat parçaları */
  segments: { fromKm: number; line: [number, number][] }[]
  days: RouteDay[]
  widthKm: number
}

const Context = createContext<RouteMapData>({ segments: [], days: [], widthKm: 0 })

export const useRouteMapData = () => useContext(Context)

export function RouteMapDataProvider({ data, children }: { data: RouteMapData; children: React.ReactNode }) {
  return <Context value={data}>{children}</Context>
}
