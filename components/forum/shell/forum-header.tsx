import Link from "next/link"
import { Suspense } from "react"
import { ArrowLeft, SquarePen } from "lucide-react"

import { LogoMark } from "@/components/brand/logo"
import { ForumSearchForm } from "@/components/forum/shell/search-form"
import { HeaderUser, HeaderUserFallback } from "@/components/layout/header-user"
import { buttonVariants } from "@/components/ui/button"

const focus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/60"

/** `role`: kabuk kök `<main>` içinde durduğu için yer işareti açıkça verilir. Forumun kendi başlığı: gece zemini, forum adı, konu araması. Siteye dönüş en solda. */
export function ForumHeader() {
  return (
    <header role="banner" className="forum-night sticky top-0 z-40 pt-safe">
      <div className="px-safe mx-auto flex h-16 max-w-[82rem] items-center gap-2 lg:gap-5">
        <Link
          href="/"
          aria-label="Campinly ana sayfasına dön"
          className={`-ml-2 inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium text-muted-foreground transition-[background-color,color,scale] duration-150 ease-out-strong hover:bg-accent hover:text-foreground active:scale-[0.97] lg:ml-0 lg:w-auto lg:bg-card lg:px-4 ${focus}`}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span className="hidden lg:inline">Campinly</span>
        </Link>
        <Link href="/forum" className={`inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-1 ${focus}`}>
          <LogoMark className="size-8 text-foreground" />
          <span className="font-display text-[1.5rem] leading-none font-bold tracking-tight">Forum</span>
        </Link>

        <ForumSearchForm id="forum-ust-arama" className="ml-auto hidden max-w-sm flex-1 md:block lg:ml-4" inputClassName="bg-card placeholder:text-muted-foreground" />

        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <Link href="/forum/yeni" className={buttonVariants({ variant: "ember", className: "hidden rounded-full md:inline-flex" })}>
            <SquarePen aria-hidden="true" />
            Konu aç
          </Link>
          {/* Başlıkta tek birincil düğme "Konu aç": üyelik bağlantıları yalın kalır */}
          <div className="md:[&_a[href='/kayit']]:bg-transparent md:[&_a[href='/kayit']]:text-foreground md:[&_a[href='/kayit']]:hover:bg-accent">
            <Suspense fallback={<HeaderUserFallback />}>
              <HeaderUser />
            </Suspense>
          </div>
        </div>
      </div>
    </header>
  )
}
