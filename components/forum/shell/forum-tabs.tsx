"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { MessagesSquare, Search, SquarePen, Tent, User } from "lucide-react"

import { cn } from "@/lib/utils"

const ITEMS = [
  { href: "/forum", label: "Konular", icon: MessagesSquare },
  { href: "/forum/ara", label: "Ara", icon: Search },
  { href: "/forum/yeni", label: "Konu aç", icon: SquarePen, primary: true },
  { href: "/hesap", label: "Hesabım", icon: User },
  { href: "/", label: "Campinly", icon: Tent },
]

export function ForumTabsBar({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Forum alt gezinme" className="glass forum-night fixed inset-x-3 bottom-(--tabbar-inset) z-40 mx-auto max-w-md rounded-full p-1 md:hidden">
      <ul className="grid h-[calc(var(--tabbar-height)-0.5rem)] grid-cols-5">
        {ITEMS.map(({ href, label, icon: Icon, primary }) => {
          // Kategori ve konu sayfaları "Konular" altında sayılır
          const active = pathname !== null && (pathname === href || (href === "/forum" && pathname.startsWith("/forum/") && pathname !== "/forum/ara" && pathname !== "/forum/yeni"))
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group/tab flex flex-1 flex-col items-center justify-center gap-1 rounded-full outline-none [-webkit-tap-highlight-color:transparent] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  active || primary ? "text-foreground" : "text-foreground/80"
                )}
              >
                <span
                  className={cn(
                    "grid h-7 w-12 place-items-center rounded-full transition-[background-color,scale] duration-150 ease-out-strong group-active/tab:scale-[0.95]",
                    primary ? "bg-ember text-ember-foreground" : active && "bg-accent"
                  )}
                >
                  <Icon className="size-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                </span>
                <span className={cn("text-[0.6875rem] leading-none", active ? "font-bold" : "font-medium")}>{label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function ForumTabs() {
  return <ForumTabsBar pathname={usePathname()} />
}
