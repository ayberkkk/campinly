/** Türkiye'nin 7 coğrafi bölgesi (il sınırlarına göre). SAF modül: istemci ve sunucu ortak kullanır. */
export const REGIONS = [
  { slug: "marmara", name: "Marmara", provinces: ["balikesir", "bilecik", "bursa", "canakkale", "edirne", "istanbul", "kirklareli", "kocaeli", "sakarya", "tekirdag", "yalova"] },
  { slug: "ege", name: "Ege", provinces: ["afyonkarahisar", "aydin", "denizli", "izmir", "kutahya", "manisa", "mugla", "usak"] },
  { slug: "akdeniz", name: "Akdeniz", provinces: ["adana", "antalya", "burdur", "hatay", "isparta", "kahramanmaras", "mersin", "osmaniye"] },
  { slug: "ic-anadolu", name: "İç Anadolu", provinces: ["aksaray", "ankara", "cankiri", "eskisehir", "karaman", "kayseri", "kirikkale", "kirsehir", "konya", "nevsehir", "nigde", "sivas", "yozgat"] },
  { slug: "karadeniz", name: "Karadeniz", provinces: ["amasya", "artvin", "bartin", "bayburt", "bolu", "corum", "duzce", "giresun", "gumushane", "karabuk", "kastamonu", "ordu", "rize", "samsun", "sinop", "tokat", "trabzon", "zonguldak"] },
  { slug: "dogu-anadolu", name: "Doğu Anadolu", provinces: ["agri", "ardahan", "bingol", "bitlis", "elazig", "erzincan", "erzurum", "hakkari", "igdir", "kars", "malatya", "mus", "tunceli", "van"] },
  { slug: "guneydogu-anadolu", name: "Güneydoğu Anadolu", provinces: ["adiyaman", "batman", "diyarbakir", "gaziantep", "kilis", "mardin", "sanliurfa", "siirt", "sirnak"] },
] as const satisfies ReadonlyArray<{ slug: string; name: string; provinces: readonly string[] }>

export type RegionSlug = (typeof REGIONS)[number]["slug"]

export const regionBySlug = (slug: string | undefined) => REGIONS.find((r) => r.slug === slug)

/** İlin bağlı olduğu bölge. */
export const regionOfProvince = (il: string | undefined) =>
  il ? REGIONS.find((r) => (r.provinces as readonly string[]).includes(il)) : undefined
