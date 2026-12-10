"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"
import { ChevronRight, ExternalLink, Menu, X } from "lucide-react"

import { Logo } from "@/components/brand/logo"
import { ADMIN_NAV, crumbsFor, isActive, type AdminNavCounts } from "@/components/admin/nav"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

export type AdminShellUser = { name: string; image: string | null; role: "MODERATOR" | "ADMIN" }

function NavList({ role, counts, pathname, onNavigate }: { role: AdminShellUser["role"]; counts?: AdminNavCounts; pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Yönetim menüsü" className="flex flex-col gap-5">
      {ADMIN_NAV.map((group) => {
        const items = group.items.filter((i) => !i.adminOnly || role === "ADMIN")
        if (items.length === 0) return null
        return (
          <div key={group.label}>
            <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{group.label}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => {
                const active = isActive(pathname, item.href, item.exclude)
                const count = item.countKey ? counts?.[item.countKey] : undefined
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                        active ? "bg-accent text-accent-foreground" : "text-foreground/80 hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <item.icon className={cn("size-[1.125rem] shrink-0", active ? "text-primary" : "text-muted-foreground")} aria-hidden="true" />
                      <span className="flex-1">{item.label}</span>
                      {count ? (
                        <span className="min-w-6 rounded-full bg-primary px-1.5 py-0.5 text-center text-xs font-semibold text-primary-foreground tabular-nums">
                          {count > 99 ? "99+" : count}
                          <span className="sr-only"> bekleyen</span>
                        </span>
                      ) : null}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

/** Yönetim kabuğu: sabit sol menü (lg+), mobilde çekmece; üstte ekmek kırıntısı, "Siteyi aç", kullanıcı. */
export function AdminShell({ user, counts, children }: { user: AdminShellUser; counts?: AdminNavCounts; children: React.ReactNode }) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const crumbs = crumbsFor(pathname)
  const initial = user.name.trim().charAt(0).toLocaleUpperCase("tr") || "?"

  return (
    <div data-admin-page className="flex min-h-dvh w-full flex-1 bg-background">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r bg-sidebar px-3 py-4 lg:flex">
        <div className="flex items-center gap-2 px-2">
          <Logo href="/admin" />
          <span className="rounded-md bg-secondary px-1.5 py-0.5 text-xs font-semibold text-secondary-foreground">Yönetim</span>
        </div>
        <NavList role={user.role} counts={counts} pathname={pathname} />
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-72 max-w-[85vw] gap-6 overflow-y-auto bg-sidebar px-3 py-4 sm:max-w-72">
          <div className="flex items-center justify-between gap-2 px-2">
            <SheetTitle className="font-display text-lg font-bold text-primary">Yönetim</SheetTitle>
            <Button type="button" variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Menüyü kapat">
              <X aria-hidden="true" />
            </Button>
          </div>
          <SheetDescription className="sr-only">Yönetim paneli bölümleri</SheetDescription>
          <NavList role={user.role} counts={counts} pathname={pathname} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex w-full min-w-0 flex-1 flex-col">
        <header className="pt-safe sticky top-0 z-30 border-b bg-background">
          <div className="flex min-h-14 items-center gap-2 px-3 sm:px-5">
            <Button type="button" variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Menüyü aç" aria-expanded={open}>
              <Menu aria-hidden="true" />
            </Button>
            <nav aria-label="Konum" className="min-w-0 flex-1">
              <ol className="flex items-center gap-1 text-sm text-muted-foreground">
                {crumbs.map((c, i) => {
                  const last = i === crumbs.length - 1
                  return (
                    <li key={c.label} className={cn("flex min-w-0 items-center gap-1", !last && "max-sm:hidden")}>
                      {i > 0 ? <ChevronRight className="size-3.5 shrink-0 max-sm:hidden" aria-hidden="true" /> : null}
                      {c.href && !last ? (
                        <Link href={c.href} className="rounded px-1 py-1.5 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 outline-none">
                          {c.label}
                        </Link>
                      ) : (
                        <span aria-current={last ? "page" : undefined} className={cn("truncate px-1", last && "font-semibold text-foreground")}>
                          {c.label}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ol>
            </nav>
            <Link
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-primary outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Siteyi aç
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only">(yeni sekmede açılır)</span>
            </Link>
            <div className="flex items-center gap-2 border-l pl-3">
              <Avatar size="default">
                {user.image ? <AvatarImage src={user.image} alt="" /> : null}
                <AvatarFallback className="bg-primary text-sm font-semibold text-primary-foreground">{initial}</AvatarFallback>
              </Avatar>
              <div className="hidden min-w-0 leading-tight sm:block">
                <p className="max-w-40 truncate text-sm font-semibold">{user.name}</p>
                <p className="text-xs text-muted-foreground">{user.role === "ADMIN" ? "Yönetici" : "Moderatör"}</p>
              </div>
            </div>
          </div>
        </header>
        <div className="w-full max-w-[90rem] flex-1 px-4 py-6 sm:px-6 md:py-8 lg:px-8">
          {children}
        </div>
      </div>
    </div>
  )
}
