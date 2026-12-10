import { Camera, FileClock, Flag, LayoutDashboard, Users, type LucideIcon } from "lucide-react"

/** Yönetim menüsü: gruplar, yollar, görünürlük. Rozet sayıları `AdminChrome`'dan gelir (anahtar = `countKey`). */
export type AdminNavItem = {
  href: string
  label: string
  icon: LucideIcon
  /** Menüde yalnızca yönetici (admin) görür. */
  adminOnly?: boolean
  countKey?: "reports" | "photos"
}

export type AdminNavGroup = { label: string; items: AdminNavItem[] }

export const ADMIN_NAV: AdminNavGroup[] = [
  { label: "Genel", items: [{ href: "/admin", label: "Pano", icon: LayoutDashboard }] },
  {
    label: "Moderasyon",
    items: [
      { href: "/admin/sikayetler", label: "Şikâyetler", icon: Flag, countKey: "reports" },
      { href: "/admin/fotograflar", label: "Fotoğraflar", icon: Camera, countKey: "photos" },
    ],
  },
  { label: "Topluluk", items: [{ href: "/admin/kullanicilar", label: "Kullanıcılar", icon: Users }] },
  { label: "Sistem", items: [{ href: "/admin/denetim", label: "Denetim kaydı", icon: FileClock, adminOnly: true }] },
]

export type AdminNavCounts = { reports: number; photos: number }

const TITLES: Record<string, string> = {
  "/admin": "Pano",
  "/admin/sikayetler": "Şikâyetler",
  "/admin/fotograflar": "Fotoğraflar",
  "/admin/kullanicilar": "Kullanıcılar",
  "/admin/denetim": "Denetim kaydı",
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

export function isActive(pathname: string, href: string): boolean {
  const clean = pathname.replace(/\/+$/, "") || "/admin"
  return href === "/admin" ? clean === "/admin" : clean === href || clean.startsWith(`${href}/`)
}
