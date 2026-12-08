import { Suspense } from "react"
import { Search } from "lucide-react"

import { Logo } from "@/components/brand/logo"
import { HeaderUser, HeaderUserFallback } from "@/components/layout/header-user"
import { MainNav } from "@/components/layout/main-nav"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background pt-safe">
      <div className="px-safe mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 py-2 md:flex-nowrap">
        <Logo />
        <MainNav variant="inline" />

        {/* Arama (aşama b'de açılır). Mobilde ikinci satır, masaüstünde ortada. */}
        <div role="search" className="order-last basis-full md:order-none md:basis-auto md:flex-1 md:max-w-md md:ml-auto">
          <label htmlFor="site-search" className="sr-only">
            Kamp alanı veya il ara
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="site-search"
              type="search"
              disabled
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Kamp alanı veya il ara (yakında)"
              className="h-11 w-full rounded-lg border border-input bg-card pr-3 pl-9 text-base text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-75 md:h-10"
            />
          </div>
        </div>

        <div className="ml-auto md:ml-0">
          <Suspense fallback={<HeaderUserFallback />}>
            <HeaderUser />
          </Suspense>
        </div>
      </div>
    </header>
  )
}
