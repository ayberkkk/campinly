"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { ChevronDown, Info, LocateFixed, Loader2, MapPinned, Minus, Plus, SlidersHorizontal, Undo2, X } from "lucide-react"

import { CampCard, CampCardSkeleton } from "@/components/campsite/camp-card"
import { CampIcon } from "@/components/icons/camp-icons"
import { BottomSheet, type Snap } from "@/components/map/bottom-sheet"
import {
  apiParams,
  fetchAreas,
  fetchCampsites,
  fetchFilteredPoints,
  fetchMapPoints,
  type NearPoint,
} from "@/components/map/campsite-api"
import { type Camera, CampsiteMap, type CampsiteMapHandle, type ViewportChange } from "@/components/map/campsite-map"
import { CampsiteSearch } from "@/components/map/campsite-search"
import { FilterDrawer } from "@/components/map/filter-drawer"
import { MapAttribution, MapLegend } from "@/components/map/map-bits"
import { SelectedCard, type SelectedPoint } from "@/components/map/selected-card"
import { Button } from "@/components/ui/button"
import { REGIONS, regionBySlug, regionOfProvince } from "@/lib/geo/regions"
import type { AreasFC } from "@/lib/services/map-areas"
import { formatCount, SORT_LABEL } from "@/lib/ui/campsite-format"
import type { Bbox, CampsiteListItem, MapPointProps, PointsFC, ProvinceCount, SortKey } from "@/lib/ui/campsite-types"
import { activeFilterCount, filtersFromSearch, filtersToParams, type FilterState } from "@/lib/ui/filter-params"
import { cn } from "@/lib/utils"

const TURKEY_BBOX: Bbox = [25.6, 35.8, 44.9, 42.2]
const PAGE_SIZE = 20
/** Yan panel düzeni bu genişlikten itibaren; altında harita tam genişlikte, liste alt sayfa (bottom-sheet) */
const DESKTOP = "(min-width: 64rem)"

type ListState = { items: CampsiteListItem[]; total: number | null; key: string; error?: string }
type Geo = "idle" | "asking" | "denied" | "unsupported" | "error"

const chipBase =
  "relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[0.9375rem] font-semibold whitespace-nowrap shadow-sm transition-[background-color,border-color,transform,translate,scale,color] duration-150 ease-out-strong outline-none after:absolute after:-inset-y-0.5 after:inset-x-0 after:content-[''] active:scale-[0.96] focus-visible:ring-3 focus-visible:ring-ring/50"

export function Explorer({ provinces }: { provinces: ProvinceCount[] }) {
  const searchParams = useSearchParams()
  const [filters, setFilters] = useState<FilterState>(() => filtersFromSearch(searchParams))
  const filtersKey = filtersToParams(filters).toString()
  const nFilters = activeFilterCount(filters)

  const mapRef = useRef<CampsiteMapHandle>(null)
  const [snap, setSnap] = useState<Snap>("peek")
  const [filterOpen, setFilterOpen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  // Pin seçimiyle yakınlaşmadan önceki kamera: "Görünüme dön" bunu geri yükler
  const [prevCam, setPrevCam] = useState<Camera | null>(null)
  const snapRef = useRef<Snap>(snap)
  useEffect(() => {
    snapRef.current = snap
  })

  // --- Harita verisi ---
  const [allPts, setAllPts] = useState<PointsFC | null>(null)
  const [ptsError, setPtsError] = useState<string | null>(null)
  const [filterError, setFilterError] = useState<{ key: string; msg: string } | null>(null)
  const [mapRetry, setMapRetry] = useState(0)
  const [filtered, setFiltered] = useState<{ key: string; fc: PointsFC } | null>(null)
  const fitNext = useRef(nFilters > 0)

  useEffect(() => {
    fetchMapPoints()
      .then((fc) => {
        setAllPts(fc)
        setPtsError(null)
      })
      .catch((e: Error) => setPtsError(e.message))
  }, [mapRetry])

  useEffect(() => {
    if (nFilters === 0) {
      if (fitNext.current) {
        fitNext.current = false
        mapRef.current?.fitBounds(TURKEY_BBOX, { maxZoom: 6 })
      }
      return
    }
    const ctl = new AbortController()
    fetchFilteredPoints(filters, ctl.signal)
      .then((fc) => {
        setFiltered({ key: filtersKey, fc })
        // Bölge/il seçiliyse harita sınıra sığar (CampsiteMap `area`), noktalara değil
        if (filters.il || filters.region) fitNext.current = false
        else if (fitNext.current && fc.features.length) {
          fitNext.current = false
          const lngs = fc.features.map((f) => f.geometry.coordinates[0])
          const lats = fc.features.map((f) => f.geometry.coordinates[1])
          mapRef.current?.fitBounds([Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)], { maxZoom: 11, bottom: 140 })
        }
      })
      .catch((e: Error) => {
        if (!ctl.signal.aborted) setFilterError({ key: filtersKey, msg: e.message })
      })
    return () => ctl.abort()
    // filters nesnesi yerine anahtarı izleriz
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersKey, mapRetry])

  // --- Sınırlar: bölgeler (seçim yokken) ve seçili bölge/il/ilçe ---
  const [regionAreas, setRegionAreas] = useState<AreasFC | null>(null)
  const [placeArea, setPlaceArea] = useState<{ key: string; fc: AreasFC } | null>(null)
  const placeKey = filters.il ? new URLSearchParams({ il: filters.il, ...(filters.ilce ? { ilce: filters.ilce } : {}) }).toString() : ""
  // Sınır alınamazsa harita ve liste aynen çalışır; yalnızca çizgi görünmez
  useEffect(() => {
    fetchAreas().then(setRegionAreas, () => undefined)
  }, [])
  useEffect(() => {
    if (!placeKey) return
    let stale = false
    fetchAreas(placeKey).then(
      (fc) => {
        if (!stale) setPlaceArea({ key: placeKey, fc })
      },
      () => undefined
    )
    return () => {
      stale = true
    }
  }, [placeKey])
  const region = regionBySlug(filters.region) ?? regionOfProvince(filters.il)
  const area = placeKey
    ? placeArea?.key === placeKey
      ? (placeArea.fc.features[0] ?? null)
      : null
    : (regionAreas?.features.find((f) => f.properties.slug === filters.region) ?? null)

  const mapError = ptsError ?? (filterError?.key === filtersKey && nFilters > 0 ? filterError.msg : null)
  const mapData = nFilters === 0 ? allPts : (filtered?.fc ?? null)
  const filtering = nFilters > 0 && filtered?.key !== filtersKey

  // --- Görünüm + liste ---
  const [viewport, setViewport] = useState<ViewportChange | null>(null)
  const vpTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const onViewport = useCallback((v: ViewportChange) => {
    clearTimeout(vpTimer.current)
    vpTimer.current = setTimeout(() => setViewport(v), 280)
  }, [])
  useEffect(() => () => clearTimeout(vpTimer.current), [])

  const [user, setUser] = useState<NearPoint | null>(null)
  const [nearOn, setNearOn] = useState(false)
  const [geo, setGeo] = useState<Geo>("idle")
  const near = useMemo<NearPoint | null>(() => (nearOn && user ? { lat: user.lat, lng: user.lng } : null), [nearOn, user])
  const sort: SortKey = filters.sort && (filters.sort !== "distance" || near) ? filters.sort : near ? "distance" : "rating"

  const bboxKey = viewport ? viewport.bbox.map((n) => n.toFixed(3)).join(",") : ""
  const nearKey = near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : ""
  const resetKey = `${filtersKey}|${bboxKey}|${nearKey}|${sort}`
  const [pageState, setPageState] = useState({ key: resetKey, page: 1 })
  const page = pageState.key === resetKey ? pageState.page : 1
  const [retry, setRetry] = useState(0)
  const reqKey = `${resetKey}|${page}|${retry}`
  const [list, setList] = useState<ListState>({ items: [], total: null, key: "", error: undefined })

  useEffect(() => {
    if (!viewport) return
    const ctl = new AbortController()
    fetchCampsites(apiParams(filters, { bbox: viewport.bbox, near, radiusKm: near ? 50 : undefined, sort, page, size: PAGE_SIZE }), ctl.signal)
      .then((r) =>
        setList((l) => ({
          items: r.page > 1 ? [...l.items, ...r.items.filter((i) => !l.items.some((x) => x.id === i.id))] : r.items,
          total: r.total,
          key: reqKey,
          error: undefined,
        }))
      )
      .catch((e: Error) => {
        if (!ctl.signal.aborted) setList((l) => ({ ...l, key: reqKey, error: e.message }))
      })
    return () => ctl.abort()
    // reqKey filtre/bbox/near/sort/sayfa değişimini özetler
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reqKey, viewport !== null])

  const listStatus: "loading" | "ready" | "error" = !viewport || list.key !== reqKey ? "loading" : list.error ? "error" : "ready"

  // --- Seçim ---
  const [selected, setSelected] = useState<SelectedPoint | null>(null)
  const [detail, setDetail] = useState<CampsiteListItem | undefined>()

  const select = useCallback((p: MapPointProps, lngLat: [number, number]) => {
    setSelected({ ...p, lng: lngLat[0], lat: lngLat[1] })
    setSnap((s) => (s === "full" ? "peek" : s))
    const mobile = !window.matchMedia(DESKTOP).matches
    // Alt sayfanın örttüğü bölgeyi hesaba kat: pin, görünen alanın ortasına otursun
    const offsetY = !mobile ? 0 : snapRef.current === "half" ? Math.round(window.innerHeight * 0.25) + 15 : 120
    setPrevCam((c) => c ?? mapRef.current?.getCamera() ?? null)
    mapRef.current?.flyTo(lngLat[0], lngLat[1], { zoom: 11, offsetY })
  }, [])

  // Kullanıcı seçimden sonra kendi gezindiyse kayıtlı kamera bayat: "Görünüme dön" kalkar
  const clearPrevCam = useCallback(() => setPrevCam(null), [])

  const restoreView = () => {
    if (prevCam) mapRef.current?.restoreCamera(prevCam)
    setPrevCam(null)
    setSelected(null)
  }

  // Seçili kamp için ayrıntı (olanaklar, il/ilçe): listede yoksa küçük bbox ile getir
  const inList = selected ? list.items.find((i) => i.id === selected.id) : undefined
  const selectedItem = inList ?? (detail && detail.id === selected?.id ? detail : undefined)
  const selectedId = selected?.id
  const selLat = selected?.lat
  const selLng = selected?.lng
  useEffect(() => {
    if (!selectedId || selLat === undefined || selLng === undefined || inList) return
    const ctl = new AbortController()
    const d = 0.0006
    fetchCampsites(new URLSearchParams({ bbox: [selLng - d, selLat - d, selLng + d, selLat + d].join(","), boyut: "10" }), ctl.signal)
      .then((r) => setDetail(r.items.find((i) => i.id === selectedId)))
      .catch(() => undefined)
    return () => ctl.abort()
  }, [selectedId, selLat, selLng, inList])

  // Klavyeyle (liste düğmesi/arama) seçilince odak o öğede kalır; kart kapanınca odak oraya döner (kaybolmaz)
  const triggerRef = useRef<HTMLElement | null>(null)
  const closeSelected = useCallback(() => {
    setSelected(null)
    const t = triggerRef.current
    triggerRef.current = null
    if (t && t.isConnected && document.activeElement !== t) requestAnimationFrame(() => t.focus({ preventScroll: true }))
  }, [])

  const selectItem = (c: CampsiteListItem) => {
    const a = document.activeElement
    triggerRef.current = a instanceof HTMLElement && a !== document.body ? a : null
    select({ id: c.id, slug: c.slug, name: c.name, kind: c.kind, fee: c.fee, rating: c.ratingAvg }, [c.lng, c.lat])
  }

  useEffect(() => {
    if (!legendOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) setLegendOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [legendOpen])

  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || filterOpen || e.defaultPrevented) return
      // Arama kutusunda/seçicide yazarken Escape seçimi silmesin
      const target = e.target as HTMLElement | null
      if (target?.closest?.("input, textarea, select, [role=combobox], [role=listbox]")) return
      // Odak kartın içindeyse kapanınca tetikleyiciye dön; değilse olduğu yerde kalsın
      if (target?.closest?.("[data-selected-card]")) closeSelected()
      else setSelected(null)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [selected, filterOpen, closeSelected])

  // --- Filtreler ---
  const applyFilters = useCallback((f: FilterState) => {
    fitNext.current = true
    setPrevCam(null)
    setFilters(f)
    const qs = filtersToParams(f).toString()
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname)
    setSelected(null)
  }, [])

  const pickRegion = (slug: string) => {
    setSnap("peek")
    applyFilters({ ...filters, region: regionBySlug(slug)?.slug, il: undefined, ilce: undefined })
  }
  const pickProvince = (slug: string) => {
    setSnap("peek")
    applyFilters({ ...filters, il: slug, ilce: undefined, region: undefined })
  }

  const toggleQuick = (patch: (f: FilterState) => FilterState) => applyFilters(patch(filters))

  // --- Yakınımdaki kamplar (konum yalnızca butona basınca istenir) ---
  const locateRef = useRef<() => void>(() => {})
  const locate = () => {
    if (nearOn) {
      setNearOn(false)
      return
    }
    if (!("geolocation" in navigator)) {
      setGeo("unsupported")
      return
    }
    setGeo("asking")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setUser(p)
        setNearOn(true)
        setGeo("idle")
        setSelected(null)
        setPrevCam(null)
        setSnap("half")
        mapRef.current?.flyTo(p.lng, p.lat, { zoom: 9.6, offsetY: window.matchMedia(DESKTOP).matches ? 0 : 100 })
      },
      (err) => setGeo(err.code === err.PERMISSION_DENIED ? "denied" : "error"),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 }
    )
  }

  useEffect(() => {
    locateRef.current = locate
  })

  // Açılış sayfasındaki "Yakınımdaki kamplar" bağlantısı (/harita?konum=1): kullanıcı dokunarak geldi; izin penceresi şimdi açılır
  const autoLocate = useRef(searchParams.get("konum") === "1")
  useEffect(() => {
    if (!autoLocate.current) return
    autoLocate.current = false
    const p = new URLSearchParams(window.location.search)
    p.delete("konum")
    window.history.replaceState(null, "", p.toString() ? `?${p}` : window.location.pathname)
    const t = setTimeout(() => locateRef.current(), 0)
    return () => clearTimeout(t)
  }, [])

  const fullListHref = useMemo(() => {
    const p = filtersToParams(filters)
    if (near) p.set("yakin", `${near.lat.toFixed(2)},${near.lng.toFixed(2)}`)
    const qs = p.toString()
    return qs ? `/kamp-alanlari?${qs}` : "/kamp-alanlari"
  }, [filters, near])

  // Açılış kamerası (yalnızca alt sayfa düzeni): Türkiye, arama + çip satırı ile alt sayfanın arasına sığsın;
  // en üstteki pinler/küme rozetleri çiplerin altında kalmasın.
  const initialFit = useCallback(
    () => (window.matchMedia(DESKTOP).matches ? null : { bbox: TURKEY_BBOX, maxZoom: 5.4, padding: { top: 120, bottom: 120, left: 8, right: 8 } }),
    []
  )

  const quick = {
    tents: !!filters.tents,
    caravans: !!filters.caravans,
    free: filters.fee === "free",
    water: filters.amenities.includes("water"),
    electricity: filters.amenities.includes("electricity"),
  }
  const chip = (on: boolean) =>
    cn(chipBase, on ? "border-primary bg-primary text-primary-foreground" : "border-transparent bg-card text-foreground hover:bg-accent")

  const loading = listStatus === "loading"
  const hasMore = list.total !== null && list.items.length < list.total
  const countText = list.total === null ? "…" : formatCount(list.total)

  // Seçim yokken en çok alanı olan iller; bölge seçiliyken o bölgenin illeri
  const shownProvinces = region
    ? provinces.filter((p) => p.count > 0 && (region.provinces as readonly string[]).includes(p.slug))
    : nFilters === 0
      ? provinces.slice(0, 16)
      : []

  const sheetHeader = (
    <div className="flex items-baseline gap-2 px-4 pb-2.5 lg:pt-4">
      <h2 className="font-display text-base leading-none font-semibold" aria-live="polite" aria-busy={loading}>
        <span className={cn("text-[1.75rem] leading-none font-bold tabular-nums transition-opacity", loading && "opacity-60")}>{countText}</span>{" "}
        kamp alanı
        <span className="sr-only"> bu harita görünümünde</span>
      </h2>
      <span aria-hidden="true" className="text-sm text-muted-foreground">
        {near ? "yakınında" : "bu görünümde"}
      </span>
      {filtering || loading ? <Loader2 aria-hidden="true" className="size-4 animate-spin self-center text-muted-foreground" /> : null}
      <Link
        href={fullListHref}
        className="-my-1.5 ml-auto inline-flex h-11 items-center self-center rounded-lg px-2.5 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50 active:opacity-70"
      >
        Tam liste
      </Link>
    </div>
  )

  return (
    <div className="relative flex min-h-0 flex-1 flex-col max-md:mb-(--tabbar-space) lg:grid lg:grid-cols-[minmax(22rem,26rem)_minmax(0,1fr)]">
      <p role="status" className="sr-only">
        {selected ? `Seçili kamp alanı: ${selected.name || "adı kayıtlı değil"}. Ayrıntı kartı açıldı.` : ""}
      </p>
      {/* Harita katmanı */}
      <div className="absolute inset-0 lg:relative lg:col-start-2 lg:row-start-1">
        <CampsiteMap
          ref={mapRef}
          data={mapData}
          selectedId={selected?.id ?? null}
          user={user}
          label="Kamp alanları haritası. Aynı alanların listesi haritanın yanında ve altında."
          initialFit={initialFit}
          regions={region ? null : regionAreas}
          area={area}
          onSelectRegion={pickRegion}
          onSelect={(p, ll) => {
            triggerRef.current = null
            if (p && ll) select(p, ll)
            else setSelected(null)
          }}
          onViewport={onViewport}
          onUserMove={clearPrevCam}
        />

        {/* Üst katman: arama, filtre, hızlı seçimler */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3 lg:p-4">
          <div className="pointer-events-auto flex max-w-xl items-start gap-2">
            <CampsiteSearch
              className="min-w-0 flex-1"
              provinces={provinces}
              defaultValue={filters.q ?? ""}
              onPickCamp={selectItem}
              onPickProvince={(p) => applyFilters({ ...filters, il: p.slug, ilce: undefined, region: undefined, q: undefined })}
              onSubmit={(q) => applyFilters({ ...filters, q })}
            />
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              aria-haspopup="dialog"
              className="relative flex h-11 shrink-0 items-center gap-2 rounded-full bg-card px-3.5 text-[0.9375rem] font-semibold shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.06),0_6px_18px_-6px_oklch(0.2_0.03_160/0.28)] transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96]"
            >
              <SlidersHorizontal aria-hidden="true" className="size-4.5" />
              <span className="max-sm:sr-only">Filtreler</span>
              {nFilters > 0 ? (
                <span className="flex size-5 items-center justify-center rounded-full bg-ember text-xs font-bold text-ember-foreground tabular-nums">
                  {nFilters}
                  <span className="sr-only"> etkin filtre</span>
                </span>
              ) : null}
            </button>
          </div>

          {/* Tek satır; sığmazsa yatay kayar, sağ kenar soluklaşır (pr-8: son çip soluk bölgenin dışında kalır). Boş yerler haritaya geçirgen. */}
          <div
            data-sheet-x
            className="pointer-events-none -mx-3 flex touch-pan-x gap-2 overflow-x-auto px-3 pr-8 pb-1 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] lg:-mx-4 lg:px-4 lg:pr-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:pointer-events-auto"
          >
            <button
              type="button"
              onClick={locate}
              disabled={geo === "asking"}
              aria-pressed={nearOn}
              className={cn(
                chipBase,
                "border-transparent bg-ember text-ember-foreground hover:bg-[color-mix(in_oklch,var(--ember),var(--foreground)_8%)]",
                nearOn && "ring-2 ring-foreground/70"
              )}
            >
              {geo === "asking" ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <LocateFixed aria-hidden="true" className="size-4" />}
              {geo === "asking" ? "Konum alınıyor…" : nearOn ? "Yakınımdakiler" : "Yakınımdaki kamplar"}
              {nearOn ? <X aria-hidden="true" className="size-3.5" /> : null}
              {nearOn ? <span className="sr-only"> (kapatmak için bas)</span> : null}
            </button>
            <span className={cn(chip(!!region), "px-0 focus-within:ring-3 focus-within:ring-ring/50")}>
              <MapPinned aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4" />
              <select
                aria-label="Bölge seç"
                value={region?.slug ?? ""}
                onChange={(e) => pickRegion(e.target.value)}
                className="h-full cursor-pointer appearance-none rounded-full bg-transparent pr-9 pl-9.5 outline-none [&>option]:bg-card [&>option]:text-foreground"
              >
                <option value="">Tüm bölgeler</option>
                {REGIONS.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 size-4" />
            </span>
            <button
              type="button"
              onClick={() => setLegendOpen((o) => !o)}
              aria-expanded={legendOpen}
              aria-controls="harita-aciklama"
              className={chip(legendOpen)}
            >
              <Info aria-hidden="true" className="size-4" />
              İşaretler
            </button>
            <button type="button" aria-pressed={quick.tents} className={chip(quick.tents)} onClick={() => toggleQuick((f) => ({ ...f, tents: f.tents ? undefined : true }))}>
              <CampIcon name="tent" className="size-4" />
              Çadır
            </button>
            <button type="button" aria-pressed={quick.caravans} className={chip(quick.caravans)} onClick={() => toggleQuick((f) => ({ ...f, caravans: f.caravans ? undefined : true }))}>
              <CampIcon name="caravan" className="size-4" />
              Karavan
            </button>
            <button type="button" aria-pressed={quick.free} className={chip(quick.free)} onClick={() => toggleQuick((f) => ({ ...f, fee: f.fee === "free" ? undefined : "free" }))}>
              <CampIcon name="free" className="size-4" />
              Ücretsiz
            </button>
            {(["water", "electricity"] as const).map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={quick[a]}
                className={chip(quick[a])}
                onClick={() =>
                  toggleQuick((f) => ({
                    ...f,
                    amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a].sort(),
                  }))
                }
              >
                <CampIcon name={a} className="size-4" />
                {a === "water" ? "Su" : "Elektrik"}
              </button>
            ))}
          </div>

          {legendOpen ? <MapLegend id="harita-aciklama" onClose={() => setLegendOpen(false)} className="w-64 shadow-sm" /> : null}
          {prevCam ? (
            <button
              type="button"
              onClick={restoreView}
              className="pointer-events-auto inline-flex h-10 w-fit items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-[0.9375rem] font-semibold shadow-sm transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96]"
            >
              <Undo2 aria-hidden="true" className="size-4" />
              Görünüme dön
            </button>
          ) : null}

          {geo !== "idle" && geo !== "asking" ? (
            <p role="status" className="pointer-events-auto flex max-w-xl items-start gap-2 rounded-xl border bg-card p-3 text-sm shadow-sm">
              <span className="flex-1">
                {geo === "denied"
                  ? "Konum izni verilmedi, sorun değil. Haritayı kendin gezebilir ya da il seçebilirsin. Konumu istediğin zaman tarayıcı ayarlarından açabilirsin."
                  : geo === "unsupported"
                    ? "Bu tarayıcı konum özelliğini desteklemiyor. Haritayı kendin gezebilir ya da il seçebilirsin."
                    : "Konumun alınamadı. Birazdan tekrar dene ya da haritayı kendin gez."}
              </span>
              <button type="button" onClick={() => setGeo("idle")} aria-label="Mesajı kapat" className="-m-2 flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50">
                <X aria-hidden="true" className="size-4" />
              </button>
            </p>
          ) : null}
          {mapError ? (
            <p role="alert" className="pointer-events-auto flex w-fit max-w-full items-center gap-2 rounded-full border border-destructive/50 bg-card py-1 pr-1 pl-3.5 text-sm shadow-sm">
              <span className="min-w-0 flex-1">{mapError}</span>
              <button
                type="button"
                onClick={() => {
                  setPtsError(null)
                  setFilterError(null)
                  setMapRetry((n) => n + 1)
                }}
                className="inline-flex h-9 shrink-0 items-center rounded-full bg-secondary px-3 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                Tekrar dene
              </button>
            </p>
          ) : null}
        </div>

        {/* Masaüstü: yakınlaştırma, atıf, açıklama, seçili kart */}
        <div className="pointer-events-none absolute right-4 bottom-4 z-10 hidden flex-col items-end gap-2 lg:flex">
          <div className="pointer-events-auto flex flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
            <button type="button" aria-label="Yakınlaştır" onClick={() => (clearPrevCam(), mapRef.current?.zoomBy(1))} className="flex size-11 items-center justify-center outline-none hover:bg-accent focus-visible:bg-accent">
              <Plus aria-hidden="true" className="size-5" />
            </button>
            <span aria-hidden="true" className="h-px bg-border" />
            <button type="button" aria-label="Uzaklaştır" onClick={() => (clearPrevCam(), mapRef.current?.zoomBy(-1))} className="flex size-11 items-center justify-center outline-none hover:bg-accent focus-visible:bg-accent">
              <Minus aria-hidden="true" className="size-5" />
            </button>
          </div>
          <MapAttribution />
        </div>
        <div className="pointer-events-none absolute bottom-4 left-4 z-10 hidden w-[22rem] flex-col gap-3 lg:flex">
          {selected ? (
            <SelectedCard point={selected} item={selectedItem} onClose={closeSelected} />
          ) : (
            <Link href="/kamp-oner" className="pointer-events-auto inline-flex min-h-9 w-fit items-center rounded-md bg-background/90 px-2.5 text-sm font-semibold text-primary underline underline-offset-4 ring-1 ring-border/70 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
              Kamp alanı öner
            </Link>
          )}
        </div>
      </div>

      {/* Liste: mobilde alt sayfa, masaüstünde sol panel */}
      <BottomSheet
        snap={snap}
        onSnapChange={setSnap}
        label="Haritadaki kamp alanları"
        header={sheetHeader}
        className="lg:col-start-1 lg:row-start-1"
        topSlot={
          snap === "full" ? null : (
            <div className="flex flex-col items-stretch gap-2 px-3 pb-2">
              {selected ? <SelectedCard point={selected} item={selectedItem} onClose={closeSelected} /> : null}
              <MapAttribution className="self-end" />
            </div>
          )
        }
      >
        <div className="pb-6">
          {!near && shownProvinces.length > 0 ? (
            <section aria-labelledby="il-baslik" className="border-b pb-3">
              <h3 id="il-baslik" className="px-4 pt-1 pb-2 text-[0.9375rem] font-semibold text-muted-foreground">
                {region ? `${region.name} illeri` : "İle göre göz at"}
              </h3>
              <ul data-sheet-x className="flex touch-pan-x gap-2 overflow-x-auto px-4 pr-10 pb-1 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {shownProvinces.map((p) => (
                  <li key={p.slug} className="shrink-0">
                    <Link
                      href={`/kamp-alanlari/${p.slug}`}
                      aria-current={filters.il === p.slug ? "true" : undefined}
                      onClick={(e) => {
                        // Haritadayken il haritada açılır; yeni sekmede açmak il sayfasına gider
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return
                        e.preventDefault()
                        pickProvince(p.slug)
                      }}
                      className="relative inline-flex h-10 items-center gap-2 rounded-full border bg-card pr-3 pl-3.5 text-[0.9375rem] font-medium aria-[current]:border-primary aria-[current]:bg-accent outline-none after:absolute after:-inset-y-0.5 after:inset-x-0 after:content-[''] hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 transition-[background-color,transform,translate,scale] duration-150 ease-out-strong active:scale-[0.97]"
                    >
                      {p.name}
                      <span className="rounded-full bg-secondary px-1.5 py-0.5 font-mono text-[0.6875rem] tabular-nums">{p.count}</span>
                    </Link>
                  </li>
                ))}
                <li className="shrink-0">
                  <Link href="/kamp-alanlari" className="inline-flex h-11 items-center rounded-full px-3 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                    Tüm iller
                  </Link>
                </li>
              </ul>
            </section>
          ) : null}

          <div className="flex items-center gap-2 px-4 py-3">
            <label htmlFor="harita-sirala" className="text-sm text-muted-foreground">
              Sırala
            </label>
            <select
              id="harita-sirala"
              value={sort}
              onChange={(e) => applyFilters({ ...filters, sort: e.target.value as SortKey })}
              className="h-11 rounded-lg border border-input bg-card px-2.5 text-[0.9375rem] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {(["rating", "reviews", "name"] as SortKey[]).map((k) => (
                <option key={k} value={k}>
                  {SORT_LABEL[k]}
                </option>
              ))}
              {near ? <option value="distance">{SORT_LABEL.distance}</option> : null}
            </select>
            {nFilters > 0 ? (
              <button type="button" onClick={() => applyFilters({ amenities: [] })} className="ml-auto inline-flex h-11 items-center rounded-lg px-2.5 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50">
                Filtreleri temizle ({nFilters})
              </button>
            ) : null}
          </div>

          <ul className="flex flex-col gap-3 px-4">
            {list.items.map((c) => (
              <li key={c.id}>
                <CampCard item={c} compact selected={selected?.id === c.id} onShowOnMap={selectItem} />
              </li>
            ))}
            {loading && (list.items.length === 0 || page > 1)
              ? Array.from({ length: page > 1 ? 1 : 4 }, (_, i) => (
                  <li key={`s${i}`}>
                    <CampCardSkeleton compact />
                  </li>
                ))
              : null}
          </ul>

          {listStatus === "error" ? (
            <div role="alert" className="mx-4 mt-3 rounded-xl border border-destructive/40 p-4 text-sm">
              <p className="font-medium">{list.error ?? "Liste yüklenemedi."}</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setRetry((n) => n + 1)}>
                Tekrar dene
              </Button>
            </div>
          ) : null}

          {listStatus === "ready" && list.items.length === 0 ? (
            <div className="mx-4 rounded-xl border border-dashed p-5 text-center">
              <p className="font-display text-lg font-semibold">Bu görünümde kamp alanı yok</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {near ? "50 km içinde kayıtlı alan bulunamadı." : "Haritayı uzaklaştır ya da filtreleri gevşet."}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => { setPrevCam(null); mapRef.current?.fitBounds(TURKEY_BBOX, { maxZoom: 6 }) }}>
                  Türkiye&apos;ye uzaklaş
                </Button>
                {nFilters > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => applyFilters({ amenities: [] })}>
                    Filtreleri temizle
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {hasMore && listStatus !== "error" ? (
            <div className="px-4 pt-3">
              <Button variant="outline" size="lg" className="w-full" disabled={loading} onClick={() => setPageState({ key: resetKey, page: page + 1 })}>
                {loading ? "Yükleniyor…" : `Daha fazla göster (${formatCount(list.total! - list.items.length)})`}
              </Button>
            </div>
          ) : null}

          {/* Tam açıkken harita örtülür ve üstteki atıf kalkar; zorunlu atıf burada da görünür */}
          <MapAttribution className="mx-4 mt-6 lg:hidden" />
          <nav aria-label="Yasal bağlantılar" className="mt-3 px-4">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <li><Link className="inline-flex min-h-8 items-center underline-offset-4 hover:underline" href="/yasal/veri-kaynaklari">Veri kaynakları</Link></li>
              <li><Link className="inline-flex min-h-8 items-center underline-offset-4 hover:underline" href="/yasal/aydinlatma-metni">Aydınlatma metni</Link></li>
              <li><Link className="inline-flex min-h-8 items-center underline-offset-4 hover:underline" href="/yasal/kullanim-sartlari">Kullanım şartları</Link></li>
            </ul>
          </nav>
        </div>
      </BottomSheet>

      <FilterDrawer open={filterOpen} onOpenChange={setFilterOpen} value={filters} onApply={applyFilters} provinces={provinces} bbox={viewport?.bbox} />
    </div>
  )
}
