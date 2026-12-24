"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BookOpen, Compass, List, MessagesSquare, Route, User } from "lucide-react"

import { cn } from "@/lib/utils"

type NavItem = {
  href: string
  label: string
  /** Geniş ekranda daha açık ad; sekmede yer dar */
  wide?: string
  icon: typeof Compass
  /** Sayfa henüz yoksa (sonraki aşamalar) tıklanamaz görünür; 404'e düşürmeyiz. */
  ready: boolean
  /** Alt sekmelerde yer yok; telefonda ana sayfa ve altbilgiden ulaşılır. */
  wideOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { href: "/harita", label: "Keşfet", wide: "Harita", icon: Compass, ready: true },
  { href: "/kamp-alanlari", label: "Liste", wide: "Kamp alanları", icon: List, ready: true },
  { href: "/rota", label: "Rota", icon: Route, ready: true, wideOnly: true },
  { href: "/forum", label: "Forum", icon: MessagesSquare, ready: true },
  { href: "/blog", label: "Blog", icon: BookOpen, ready: true, wideOnly: true },
  { href: "/hesap", label: "Hesabım", icon: User, ready: true },
]

const TAB_ITEMS = NAV_ITEMS.filter((i) => !i.wideOnly)

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/"
  // Kamp detayı (/kamp/...) "Liste" sekmesinin altında sayılır
  if (href === "/kamp-alanlari" && pathname.startsWith("/kamp/")) return true
  return pathname === href || pathname.startsWith(`${href}/`)
}

/** Mobilde alt sekme çubuğu (tabs), masaüstünde başlık içi bağlantılar (inline). */
export function MainNav({ variant }: { variant: "tabs" | "inline" }) {
  const pathname = usePathname()

  if (variant === "inline") {
    return (
      <nav aria-label="Ana gezinme" className="hidden md:block">
        <ul className="flex items-center gap-1">
          {/* Hesap geniş ekranda sağdaki menüde */}
          {NAV_ITEMS.filter((i) => i.href !== "/hesap").map((item) => {
            const active = item.ready && isActive(pathname, item.href)
            return (
              <li key={item.href}>
                {item.ready ? (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-11 items-center rounded-full px-2.5 text-[0.9375rem] font-semibold whitespace-nowrap lg:px-2 xl:px-3.5 transition-colors duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      active ? "bg-accent text-accent-foreground" : "text-foreground/85"
                    )}
                  >
                    {item.wide ?? item.label}
                  </Link>
                ) : (
                  <span
                    aria-disabled="true"
                    title="Çok yakında"
                    className="inline-flex h-10 cursor-not-allowed items-center rounded-md px-3 text-[0.9375rem] font-medium text-muted-foreground/60"
                  >
                    {item.label}
                    <span className="sr-only"> (çok yakında)</span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </nav>
    )
  }

  const activeIndex = TAB_ITEMS.findIndex((i) => i.ready && isActive(pathname, i.href))

  return (
    <nav aria-label="Alt gezinme" className="glass fixed inset-x-3 bottom-(--tabbar-inset) z-40 mx-auto max-w-md rounded-full p-1 md:hidden">
      <ul className="relative isolate grid h-[calc(var(--tabbar-height)-0.5rem)] grid-cols-4">
        {/* Seçim hapı sekmeler arasında kayar; etkin sekme yoksa görünmez */}
        <li
          aria-hidden="true"
          className={cn("absolute inset-y-0 left-0 -z-10 w-1/4 rounded-full bg-primary/12 transition-[translate,opacity] duration-250 ease-out-strong", activeIndex < 0 && "opacity-0")}
          style={{ translate: `${Math.max(0, activeIndex) * 100}% 0` }}
        />
        {TAB_ITEMS.map((item) => {
          const Icon = item.icon
          const active = item.ready && isActive(pathname, item.href)
          const inner = (
            <>
              <span
                className={cn(
                  "flex h-6 items-center justify-center transition-[scale] duration-150 ease-out-strong group-active/tab:scale-[0.95]"
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
              </span>
              <span className={cn("text-[0.6875rem] leading-none", active ? "font-bold" : "font-semibold")}>
                {item.label}
              </span>
            </>
          )
          return (
            <li key={item.href} className="flex">
              {item.ready ? (
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group/tab flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    active ? "text-primary" : "text-foreground/80"
                  )}
                >
                  {inner}
                </Link>
              ) : (
                <span
                  aria-disabled="true"
                  className="flex flex-1 cursor-not-allowed flex-col items-center justify-center gap-1 text-muted-foreground/55"
                >
                  {inner}
                  <span className="sr-only">(çok yakında)</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
