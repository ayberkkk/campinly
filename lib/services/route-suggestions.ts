/** Elle seçilmiş öneri rotaları. Kamp sayısı ve uzunluk veritabanından hesaplanır (`listRouteSuggestions`). */
export type RouteSuggestion = { title: string; from: string; to: string; via?: string }

export const ROUTE_SUGGESTIONS: RouteSuggestion[] = [
  { title: "Ege kıyısından güneye", from: "istanbul", via: "izmir", to: "antalya" },
  { title: "Karadeniz boyunca", from: "istanbul", via: "sinop", to: "trabzon" },
  { title: "Kapadokya kaçamağı", from: "ankara", to: "nevsehir" },
  { title: "Güney Ege koyları", from: "izmir", to: "mugla" },
  { title: "Likya tarafı", from: "mugla", to: "antalya" },
  { title: "Akdeniz sahili", from: "antalya", to: "mersin" },
  { title: "Güney Marmara", from: "bursa", to: "canakkale" },
  { title: "Bolu ormanları", from: "ankara", to: "bolu" },
  { title: "Trakya ve Istranca", from: "istanbul", to: "kirklareli" },
  { title: "Doğu Anadolu yaylaları", from: "van", to: "erzurum" },
]
