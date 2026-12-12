import { loadBaseStyle, type StyleJSON } from "@/lib/map/map-style"

/** Harita ortak ayarları (keşif haritası ve konum seçici): stil adresi, Türkiye merkezi/sınırı, kütüphane + stil + worker kurulumu. */
export const DEFAULT_STYLE = "https://tiles.openfreemap.org/styles/liberty"
export const TURKEY_CENTER: [number, number] = [35.2, 39.0]
/** Türkiye çevresi: harita bunun dışına kaydırılamaz. Enlem payı geniş: dikey telefonda Türkiye ve geniş bölgeler sığabilsin. */
export const MAX_BOUNDS: [[number, number], [number, number]] = [[20, 27], [50, 50]]

export const baseStyleUrl = () => process.env.NEXT_PUBLIC_MAP_STYLE_URL || DEFAULT_STYLE

/** maplibre-gl + OpenFreeMap temel stilini yükler ve worker adresini ayarlar (yalnızca istemcide çağrılır). */
export async function loadMapLibre(): Promise<{ maplibre: typeof import("maplibre-gl"); base: StyleJSON }> {
  const [maplibre, base] = await Promise.all([import("maplibre-gl"), loadBaseStyle(baseStyleUrl())])
  // Turbopack worker adresini bozuyor; modül worker'ı (kendi içinde tam) varlık olarak yayımlanır.
  maplibre.setWorkerUrl(new URL("../../node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString())
  return { maplibre, base }
}
