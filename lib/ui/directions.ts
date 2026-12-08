/** Yol tarifi bağlantıları (saf fonksiyon, istemci/sunucu ortak). */
export type DirectionsTarget = { lat: number; lng: number; name?: string }

export type DirectionsLink = { id: "google" | "apple" | "yandex"; label: string; href: string }

const fmt = (n: number) => n.toFixed(6)

export function googleMapsUrl({ lat, lng }: DirectionsTarget): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${fmt(lat)},${fmt(lng)}&travelmode=driving`
}

export function appleMapsUrl({ lat, lng, name }: DirectionsTarget): string {
  const q = name ? `&q=${encodeURIComponent(name)}` : ""
  return `https://maps.apple.com/?daddr=${fmt(lat)},${fmt(lng)}&dirflg=d${q}`
}

export function yandexMapsUrl({ lat, lng }: DirectionsTarget): string {
  // Yandex rtext: "başlangıç~varış" (enlem,boylam); başlangıç boş = kullanıcının konumu
  return `https://yandex.com.tr/harita/?rtext=~${fmt(lat)},${fmt(lng)}&rtt=auto`
}

export function directionsLinks(t: DirectionsTarget): DirectionsLink[] {
  return [
    { id: "google", label: "Google Haritalar", href: googleMapsUrl(t) },
    { id: "apple", label: "Apple Haritalar", href: appleMapsUrl(t) },
    { id: "yandex", label: "Yandex Haritalar", href: yandexMapsUrl(t) },
  ]
}
