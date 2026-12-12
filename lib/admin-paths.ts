/** Yalnızca admin'in görebildiği yönetim yolları (proxy.ts moderatöre 404 verir). Saf: edge'de de güvenle import edilir. */
export const ADMIN_ONLY_PATHS = ["/admin/denetim", "/admin/kamplar/mukerrer", "/admin/kamplar/birlestir", "/admin/osm", "/admin/icerik", "/admin/blog", "/admin/forum/kategoriler"] as const

/** Yüzde kodlu (`/admin/%64enetim`), çift eğik çizgili ya da büyük harfli biçimler de aynı yola çözülür. */
function normalize(pathname: string): string {
  let p = pathname
  try {
    p = decodeURIComponent(p)
  } catch {
    // Çözülemeyen yol: en güvenli yorum, olduğu gibi (aşağıdaki eşleşme yine de kısıtlayıcıdır).
  }
  p = p.toLowerCase().replace(/\/{2,}/g, "/")
  return p.length > 1 ? p.replace(/\/+$/, "") : p
}

export function isAdminOnlyPath(pathname: string): boolean {
  const p = normalize(pathname)
  return ADMIN_ONLY_PATHS.some((base) => p === base || p.startsWith(`${base}/`))
}
