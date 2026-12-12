"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { Compass, List, MessagesSquare, User } from "lucide-react"

import { cn } from "@/lib/utils"

type NavItem = {
  href: string
  label: string
  icon: typeof Compass
  /** Sayfa henüz yoksa (sonraki aşamalar) tıklanamaz görünür; 404'e düşürmeyiz. */
  ready: boolean
}

const NAV_ITEMS: NavItem[] = [
  { href: "/harita", label: "Keşfet", icon: Compass, ready: true },
  { href: "/kamp-alanlari", label: "Liste", icon: List, ready: true },
  { href: "/forum", label: "Forum", icon: MessagesSquare, ready: true },
  { href: "/hesap", label: "Hesabım", icon: User, ready: true },
]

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
          {NAV_ITEMS.map((item) => {
            const active = item.ready && isActive(pathname, item.href)
            return (
              <li key={item.href}>
                {item.ready ? (
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "inline-flex h-10 items-center rounded-md px-3 text-[0.9375rem] font-medium transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      active ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                    )}
                  >
                    {item.label}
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

  return (
    <nav
      aria-label="Alt gezinme"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom,0px)] md:hidden"
    >
      <ul className="mx-auto grid h-(--tabbar-height) max-w-md grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = item.ready && isActive(pathname, item.href)
          const inner = (
            <>
              <span
                className={cn(
                  "flex h-7 w-14 items-center justify-center rounded-full transition-[background-color,transform,translate,scale] duration-150 ease-out-strong group-active/tab:scale-90",
                  active && "bg-accent"
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
              </span>
              <span className={cn("text-[0.6875rem] leading-none", active ? "font-bold" : "font-medium")}>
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
                    "group/tab relative flex flex-1 flex-col items-center justify-center gap-1 outline-none [-webkit-tap-highlight-color:transparent] focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    active
                      ? "text-primary before:absolute before:top-0 before:left-1/2 before:h-0.5 before:w-8 before:-translate-x-1/2 before:rounded-full before:bg-primary before:content-['']"
                      : "text-muted-foreground"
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
