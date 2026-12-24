/** Harita ve yol tarifi bağlantıları (saf fonksiyon, istemci/sunucu ortak). */
export type DirectionsTarget = { lat: number; lng: number; name?: string }

export type DirectionsLink = { id: "google" | "apple" | "yandex"; label: string; href: string }

const fmt = (n: number) => n.toFixed(6)

/** Noktayı iğneyle açar; yol tarifinden farklı olarak ziyaretçinin konum iznine bağlı değildir. */
export function googlePlaceUrl({ lat, lng }: DirectionsTarget): string {
  return `https://www.google.com/maps/search/?api=1&query=${fmt(lat)}%2C${fmt(lng)}`
}

/** Google yol tarifi: başlangıç = ziyaretçinin konumu. */
export function googleMapsUrl({ lat, lng }: DirectionsTarget): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${fmt(lat)}%2C${fmt(lng)}&travelmode=driving`
}

export function appleMapsUrl({ lat, lng, name }: DirectionsTarget): string {
  return `https://maps.apple.com/?ll=${fmt(lat)},${fmt(lng)}&q=${encodeURIComponent(name || "Kamp alanı")}`
}

export function yandexMapsUrl({ lat, lng }: DirectionsTarget): string {
  // Yandex `pt` sırası boylam,enlem
  return `https://yandex.com.tr/harita/?pt=${fmt(lng)},${fmt(lat)}&z=15&l=map`
}

export function directionsLinks(t: DirectionsTarget): DirectionsLink[] {
  return [
    { id: "google", label: "Google Haritalar", href: googlePlaceUrl(t) },
    { id: "apple", label: "Apple Haritalar", href: appleMapsUrl(t) },
    { id: "yandex", label: "Yandex Haritalar", href: yandexMapsUrl(t) },
  ]
}

/** Kampın Google ve Yandex Haritalar'daki kaydını adıyla arar; oradaki yorumları okumak için. Adsız kamplarda kullanılmaz. */
export function reviewSearchLinks({ lat, lng, name, place }: DirectionsTarget & { name: string; place?: string }): DirectionsLink[] {
  const q = place ? `${name}, ${place}` : name
  return [
    { id: "google", label: "Google Haritalar", href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` },
    { id: "yandex", label: "Yandex Haritalar", href: `https://yandex.com.tr/harita/?text=${encodeURIComponent(name)}&ll=${fmt(lng)},${fmt(lat)}&z=14` },
  ]
}
