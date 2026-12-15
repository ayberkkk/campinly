import { PALETTES, type MapPalette, type MapTheme } from "./colors"

/**
 * OpenFreeMap (OpenMapTiles şeması) stilini çalışma zamanında Campinly paletine boyar.
 * Stil JSON'u indirilir, katmanlar kimliklerine göre yeniden renklendirilir; gürültü katmanları
 * (POI, tabela, 3B bina, tek yön oku) çıkarılır; etiketler sessizleştirilir. Kendi kaynaklarımız
 * (kamplar, konumum) ve katmanlarımız (kümeler, pinler) stilin içine eklenir; böylece tema
 * değişiminde setStyle(diff) veriyi korur.
 */
type Json = Record<string, unknown>
type L = { id: string; type: string; "source-layer"?: string; paint?: Json; layout?: Json; minzoom?: number; maxzoom?: number; filter?: unknown } & Json
export type StyleJSON = { version: 8; sources: Record<string, Json>; layers: L[]; sprite?: string; glyphs?: string } & Json

export const SRC_CAMPS = "camps"
export const SRC_ME = "me"
export const SRC_REGIONS = "regions"
export const SRC_REGION_LABELS = "region-labels"
export const SRC_AREA = "area"
export const SRC_AREA_MASK = "area-mask"
export const LYR_REGIONS = "regions-fill"
/** Bölge görünümünün bittiği yakınlık: yakından bakarken sınırlar ve bölge dokunuşu yolu kesmesin */
const REGIONS_MAX_ZOOM = 7.5
export const LYR_CLUSTERS = "camp-clusters"
export const LYR_PINS = "camp-pins"
export const LYR_SELECTED = "camp-selected"
export const EMPTY_FC = { type: "FeatureCollection", features: [] } as const

const REMOVE = /^(poi_|road_one_way|highway-shield|road_shield|airport|building-3d|aeroway_taxiway|waterway_line_label)/
const FONT = ["Noto Sans Regular"]
const FONT_BOLD = ["Noto Sans Bold"]

let cache: { url: string; promise: Promise<StyleJSON> } | null = null

export function loadBaseStyle(url: string): Promise<StyleJSON> {
  if (cache?.url === url) return cache.promise
  const promise = fetch(url).then((r) => {
    if (!r.ok) throw new Error(`Harita stili alınamadı (${r.status})`)
    return r.json() as Promise<StyleJSON>
  })
  promise.catch(() => {
    if (cache?.promise === promise) cache = null
  })
  cache = { url, promise }
  return promise
}

function paintOf(l: L, p: MapPalette, theme: MapTheme): { paint?: Json; layout?: Json; minzoom?: number } {
  const id = l.id
  const dark = theme === "dark"
  if (l.type === "background") return { paint: { "background-color": p.paper } }
  if (l.type === "raster") {
    return { paint: { "raster-saturation": -0.9, "raster-opacity": dark ? 0.16 : 0.42, "raster-brightness-max": dark ? 0.5 : 1, "raster-contrast": 0.1 } }
  }
  if (l.type === "fill-extrusion") return {}
  const fill = (color: string, opacity = 1): { paint: Json } => ({ paint: { "fill-color": color, "fill-opacity": opacity } })

  // Zemin örtüsü: orman en vurgulu, diğerleri sessiz
  if (id === "park") return fill(p.park, 0.85)
  if (id === "park_outline") return { paint: { "line-color": p.wood, "line-opacity": 0.8 } }
  if (id === "landcover_wood") return fill(p.wood)
  if (id === "landcover_grass") return fill(p.grass)
  if (id === "landcover_wetland") return fill(p.wetland)
  if (id === "landcover_sand") return fill(p.sand)
  if (id === "landcover_ice") return fill(p.ice)
  if (id === "landuse_residential") return fill(p.urban)
  if (/^landuse_(pitch|track|school|hospital|cemetery)/.test(id)) return fill(p.urban, 0.9)
  if (id === "building") return { paint: { "fill-color": p.building, "fill-opacity": 0.9, "fill-outline-color": p.paperEdge } }
  if (id === "aeroway_fill") return fill(p.urban)

  // Su: vurgulu
  if (id === "water") return fill(p.water)
  if (id.startsWith("waterway")) return { paint: { "line-color": p.waterLine } }

  // Yollar: sessiz; patikalar ember tonlu kesikli çizgi (kampçıya yarar)
  if (l.type === "line" && l["source-layer"] === "transportation") {
    if (/rail|transit/.test(id)) {
      return { paint: { "line-color": p.rail, "line-opacity": 0.55 } }
    }
    const casing = id.endsWith("_casing")
    if (/path_pedestrian/.test(id)) {
      return { paint: { "line-color": p.trail, "line-opacity": 0.85, "line-dasharray": [2, 2] } }
    }
    if (/motorway|trunk_primary/.test(id)) {
      return { paint: { "line-color": casing ? p.roadMajorCasing : p.roadMajor } }
    }
    if (/secondary_tertiary/.test(id)) {
      return { paint: { "line-color": casing ? p.roadMinorCasing : p.roadMinor, "line-opacity": 0.95 } }
    }
    return { paint: { "line-color": casing ? p.roadMinorCasing : p.roadMinor, "line-opacity": 0.9 } }
  }
  if (l.type === "fill" && id === "road_area_pattern") return { paint: { "fill-opacity": 0.2 } }

  // Sınırlar
  if (id.startsWith("boundary_")) {
    return { paint: { "line-color": p.boundary, "line-opacity": id === "boundary_3" ? 0.5 : 0.8 } }
  }

  // Etiketler: sessiz, güçlü halo
  if (l.type === "symbol") {
    const isWater = id.startsWith("water_name")
    const big = /label_city|label_state|label_country/.test(id)
    const color = isWater ? p.labelWater : big ? p.labelStrong : p.label
    // Türkçe ad önce; yoksa İngilizce/yerel ad
    const layout: Json = JSON.stringify(l.layout?.["text-field"] ?? "").includes("name_en")
      ? { "text-field": ["coalesce", ["get", "name:tr"], ["get", "name_en"], ["get", "name"]] }
      : {}
    if (id === "label_village") layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 9, 10, 14, 13]
    return {
      paint: { "text-color": color, "text-halo-color": p.halo, "text-halo-width": 1.4, "text-halo-blur": 0.4, "icon-opacity": 0.55 },
      layout,
      minzoom: id === "label_village" ? 10 : id === "highway-name-minor" ? 15.5 : undefined,
    }
  }
  return {}
}

function recolor(layers: L[], theme: MapTheme): L[] {
  const p = PALETTES[theme]
  return layers
    .filter((l) => !REMOVE.test(l.id))
    .map((l) => {
      const o = paintOf(l, p, theme)
      return {
        ...l,
        ...(o.minzoom !== undefined ? { minzoom: o.minzoom } : {}),
        paint: { ...(l.paint ?? {}), ...(o.paint ?? {}) },
        layout: { ...(l.layout ?? {}), ...(o.layout ?? {}) },
      }
    })
}

const KIND_EXPR = ["match", ["get", "kind"], "CARAVAN_SITE", "van", "tent"]
const FEE_EXPR = ["match", ["get", "fee"], "FREE", "free", "PAID", "paid", "unk"]

export const pinImageExpr = (prefix: string) => ["concat", `${prefix}-`, KIND_EXPR, "-", FEE_EXPR]

/** Pin görselinin gerçek ucu ile çapa arasındaki fark için bkz. map-images.ts */
export function buildMapStyle(base: StyleJSON, theme: MapTheme, pinTipOffset: number): StyleJSON {
  const p = PALETTES[theme]
  const t = theme === "dark" ? "d" : "l"
  const layers = recolor(base.layers, theme)

  const round = { "line-join": "round", "line-cap": "round" }
  const ours: L[] = [
    {
      id: LYR_REGIONS,
      type: "fill",
      source: SRC_REGIONS,
      maxzoom: REGIONS_MAX_ZOOM,
      paint: { "fill-color": p.primary, "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.14, 0.02] },
    },
    { id: "regions-line", type: "line", source: SRC_REGIONS, maxzoom: REGIONS_MAX_ZOOM, layout: round, paint: { "line-color": p.primary, "line-width": 1.4, "line-opacity": 0.5 } },
    // Seçili alanın dışı soluklaşır, sınırı çizilir (opaklık campsite-map.tsx MASK_OPACITY ile aynı; giriş solması orada)
    { id: "area-mask", type: "fill", source: SRC_AREA_MASK, paint: { "fill-color": p.paper, "fill-opacity": 0.62, "fill-antialias": false } },
    { id: "area-halo", type: "line", source: SRC_AREA, layout: round, paint: { "line-color": p.halo, "line-width": 6 } },
    { id: "area-line", type: "line", source: SRC_AREA, layout: round, paint: { "line-color": p.primary, "line-width": 2.5 } },
    {
      id: "region-labels",
      type: "symbol",
      source: SRC_REGION_LABELS,
      maxzoom: REGIONS_MAX_ZOOM,
      layout: { "text-field": ["get", "name"], "text-font": FONT_BOLD, "text-size": 13, "text-max-width": 7, "text-variable-anchor": ["center", "top", "bottom", "left", "right"], "text-radial-offset": 1.6, "text-justify": "auto" },
      paint: { "text-color": p.primary, "text-halo-color": p.halo, "text-halo-width": 2 },
    },
    {
      id: "me-halo",
      type: "circle",
      source: SRC_ME,
      paint: { "circle-radius": 20, "circle-color": p.me, "circle-opacity": 0.16 },
    },
    {
      id: "me-dot",
      type: "circle",
      source: SRC_ME,
      paint: { "circle-radius": 7, "circle-color": p.me, "circle-stroke-color": p.paper, "circle-stroke-width": 3 },
    },
    {
      id: LYR_CLUSTERS,
      type: "symbol",
      source: SRC_CAMPS,
      filter: ["has", "point_count"],
      layout: {
        "icon-image": ["concat", `cairn-${t}-`, ["get", "point_count_abbreviated"]],
        "icon-allow-overlap": true,
        "icon-anchor": "bottom",
        "icon-offset": [0, pinTipOffset],
      },
    },
    {
      id: LYR_PINS,
      type: "symbol",
      source: SRC_CAMPS,
      filter: ["!", ["has", "point_count"]],
      layout: {
        "icon-image": pinImageExpr(`pin-${t}`),
        "icon-allow-overlap": true,
        "icon-anchor": "bottom",
        "icon-offset": [0, pinTipOffset],
        "symbol-sort-key": ["coalesce", ["get", "rating"], 0],
        "text-field": ["step", ["zoom"], "", 11.5, ["case", ["==", ["slice", ["get", "name"], 0, 8], "İsimsiz "], "", ["get", "name"]]],
        "text-font": FONT_BOLD,
        "text-size": 11.5,
        "text-anchor": "top",
        "text-offset": [0, 0.35],
        "text-max-width": 7,
        "text-optional": true,
      },
      paint: { "text-color": p.labelStrong, "text-halo-color": p.halo, "text-halo-width": 1.6, "text-halo-blur": 0.3 },
    },
    {
      id: LYR_SELECTED,
      type: "symbol",
      source: SRC_CAMPS,
      filter: ["==", ["get", "id"], ""],
      layout: {
        "icon-image": pinImageExpr(`pinsel-${t}`),
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "icon-anchor": "center",
        "icon-size": 1,
      },
    },
  ]

  return {
    ...base,
    sources: {
      ...base.sources,
      [SRC_CAMPS]: { type: "geojson", data: EMPTY_FC, cluster: true, clusterRadius: 52, clusterMaxZoom: 12 },
      [SRC_REGIONS]: { type: "geojson", data: EMPTY_FC, promoteId: "slug", tolerance: 0.2 },
      [SRC_REGION_LABELS]: { type: "geojson", data: EMPTY_FC },
      [SRC_AREA]: { type: "geojson", data: EMPTY_FC, tolerance: 0.2 },
      [SRC_AREA_MASK]: { type: "geojson", data: EMPTY_FC, tolerance: 0.2 },
      [SRC_ME]: { type: "geojson", data: EMPTY_FC },
    },
    layers: [...layers, ...ours],
  }
}

export { FONT }
