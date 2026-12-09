import { Suspense } from "react"

import { Logo } from "@/components/brand/logo"
import { HeaderSearch } from "@/components/layout/header-search"
import { HeaderUser, HeaderUserFallback } from "@/components/layout/header-user"
import { MainNav } from "@/components/layout/main-nav"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background pt-safe">
      <div data-header-inner className="px-safe mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 py-2 md:flex-nowrap">
        <Logo />
        <Suspense fallback={<div aria-hidden="true" className="hidden h-10 w-72 md:block" />}>
          <MainNav variant="inline" />
        </Suspense>

        {/* Arama: mobilde ikinci satır, masaüstünde ortada. Ana sayfada (tam ekran harita) kendi araması var. */}
        <div
          data-header-search
          className="order-last basis-full md:order-none md:basis-auto md:flex-1 md:max-w-md md:ml-auto"
        >
          <HeaderSearch />
        </div>

        <div data-header-user className="ml-auto md:ml-0">
          <Suspense fallback={<HeaderUserFallback />}>
            <HeaderUser />
          </Suspense>
        </div>
      </div>
    </header>
  )
}
