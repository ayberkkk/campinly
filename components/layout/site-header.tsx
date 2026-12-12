import { Suspense } from "react"
import { ScrollHeader } from "./scroll-header"
import { Logo } from "@/components/brand/logo"
import { HeaderSearch } from "@/components/layout/header-search"
import { HeaderUser, HeaderUserFallback } from "@/components/layout/header-user"
import { MainNav } from "@/components/layout/main-nav"

/**
 * Yüzen cam hap. Ana sayfada en üstteyken fotoğrafın üstünde saydamdır, kaydırınca hapa dönüşür
 * (kurallar globals.css "Site başlığı"). Dar ekranda arama ayrı satırdır ve sayfayla birlikte kayar.
 */
export function SiteHeader() {
  return (
    <>
      <ScrollHeader>
        <div data-header-inner className="glass mx-auto flex h-14 max-w-6xl items-center gap-2 rounded-full pr-1.5 pl-4 lg:gap-4">
          <Logo />
          <Suspense fallback={<div aria-hidden="true" className="hidden h-11 w-72 md:block" />}>
            <MainNav variant="inline" />
          </Suspense>

          <div data-header-search className="ml-auto hidden w-full max-w-sm lg:block">
            <HeaderSearch />
          </div>

          <div data-header-user className="ml-auto shrink-0 lg:ml-0 [&_a]:rounded-full">
            <Suspense fallback={<HeaderUserFallback />}>
              <HeaderUser />
            </Suspense>
          </div>
        </div>
      </ScrollHeader>
      <div data-header-search className="px-safe relative z-30 mx-auto w-full max-w-6xl pt-1 lg:hidden">
        <HeaderSearch />
      </div>
    </>
  )
}
