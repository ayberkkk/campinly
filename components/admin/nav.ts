import { Camera, Copy, DatabaseZap, FileClock, FileText, Flag, Inbox, ListChecks, LayoutDashboard, MessagesSquare, PenLine, Store, Tent, Users, type LucideIcon } from "lucide-react"

/** Yönetim menüsü: gruplar, yollar, görünürlük. Rozet sayıları `AdminChrome`'dan gelir (anahtar = `countKey`). */
export type AdminNavItem = {
  href: string
  label: string
  icon: LucideIcon
  /** Menüde yalnızca yönetici (admin) görür. */
  adminOnly?: boolean
  countKey?: "reports" | "photos" | "suggestions" | "edits" | "claims"
  /** Bu yol önekleri başka bir menü öğesine aittir (ör. /admin/kamplar/mukerrer). */
  exclude?: string[]
}

export type AdminNavGroup = { label: string; items: AdminNavItem[] }

export const ADMIN_NAV: AdminNavGroup[] = [
  { label: "Genel", items: [{ href: "/admin", label: "Pano", icon: LayoutDashboard }] },
  {
    label: "Moderasyon",
    items: [
      { href: "/admin/sikayetler", label: "Şikâyetler", icon: Flag, countKey: "reports" },
      { href: "/admin/fotograflar", label: "Fotoğraflar", icon: Camera, countKey: "photos" },
      { href: "/admin/oneriler", label: "Öneriler", icon: Inbox, countKey: "suggestions" },
      { href: "/admin/duzeltmeler", label: "Bilgi düzeltmeleri", icon: ListChecks, countKey: "edits" },
      { href: "/admin/isletmeler", label: "İşletmeler", icon: Store, countKey: "claims" },
    ],
  },
  {
    label: "Kamp verisi",
    items: [
      { href: "/admin/kamplar", label: "Kamp alanları", icon: Tent, exclude: ["/admin/kamplar/mukerrer", "/admin/kamplar/birlestir"] },
      { href: "/admin/kamplar/mukerrer", label: "Mükerrer adaylar", icon: Copy, adminOnly: true },
      { href: "/admin/osm", label: "OSM içe aktarma", icon: DatabaseZap, adminOnly: true },
    ],
  },
  {
    label: "Topluluk",
    items: [
      { href: "/admin/forum", label: "Forum", icon: MessagesSquare },
      { href: "/admin/kullanicilar", label: "Kullanıcılar", icon: Users },
    ],
  },
  {
    label: "İçerik",
    items: [
      { href: "/admin/blog", label: "Blog", icon: PenLine, adminOnly: true },
      { href: "/admin/icerik", label: "Site metinleri", icon: FileText, adminOnly: true },
    ],
  },
  {
    label: "Sistem",
    items: [
      { href: "/admin/denetim", label: "Denetim kaydı", icon: FileClock, adminOnly: true },
    ],
  },
]

export type AdminNavCounts = { reports: number; photos: number; suggestions?: number; edits?: number; claims?: number }

const TITLES: Record<string, string> = {
  "/admin": "Pano",
  "/admin/sikayetler": "Şikâyetler",
  "/admin/fotograflar": "Fotoğraflar",
  "/admin/oneriler": "Öneriler",
  "/admin/duzeltmeler": "Bilgi düzeltmeleri",
  "/admin/isletmeler": "İşletme başvuruları",
  "/admin/kamplar/mukerrer": "Mükerrer adaylar",
  "/admin/kamplar/birlestir": "Birleştir",
  "/admin/kamplar": "Kamp alanları",
  "/admin/osm": "OSM içe aktarma",
  "/admin/forum/kategoriler": "Forum kategorileri",
  "/admin/forum": "Forum",
  "/admin/kullanicilar": "Kullanıcılar",
  "/admin/denetim": "Denetim kaydı",
  "/admin/icerik": "Site metinleri",
  "/admin/blog/yeni": "Yeni yazı",
  "/admin/blog": "Blog",
}

/** Yol → ekmek kırıntısı. Alt sayfa (ör. kullanıcı ayrıntısı) üst bölümün altına "Ayrıntı" olarak eklenir. */
export function crumbsFor(pathname: string): { href?: string; label: string }[] {
  const clean = pathname.replace(/\/+$/, "") || "/admin"
  const out: { href?: string; label: string }[] = [{ href: "/admin", label: "Yönetim" }]
  if (clean === "/admin") return [{ label: "Yönetim" }, { label: "Pano" }]
  const section = Object.keys(TITLES).find((k) => k !== "/admin" && (clean === k || clean.startsWith(`${k}/`)))
  if (!section) return out
  if (clean === section) return [...out, { label: TITLES[section] }]
  return [...out, { href: section, label: TITLES[section] }, { label: "Ayrıntı" }]
}

export function isActive(pathname: string, href: string, exclude: string[] = []): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/admin"
  if (exclude.some((x) => clean === x || clean.startsWith(`${x}/`))) return false
  return href === "/admin" ? clean === "/admin" : clean === href || clean.startsWith(`${href}/`)
}
