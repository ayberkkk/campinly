import type { Metadata, Viewport } from "next"
import { Suspense } from "react"

import { ForumFooter } from "@/components/forum/shell/forum-footer"
import { ForumHeader } from "@/components/forum/shell/forum-header"
import { ForumTabs, ForumTabsBar } from "@/components/forum/shell/forum-tabs"
import { FORUM_NAME } from "@/lib/seo/forum-metadata"

export const metadata: Metadata = {
  title: { default: FORUM_NAME, template: `%s | ${FORUM_NAME}` },
}

// Tarayıcı çubuğu forumun gece başlığıyla aynı renkte
export const viewport: Viewport = { themeColor: "#0e241d" }

/** Forumun kendi kabuğu. Sitenin başlığı, alt bilgisi ve alt çubuğu `data-forum-page` ile gizlenir (globals.css). */
export default function ForumLayout({ children }: LayoutProps<"/forum">) {
  return (
    <div data-forum-page className="flex flex-1 flex-col bg-(--forum-ground)">
      <a
        href="#forum-icerik"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-lg focus:bg-ember focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-ember-foreground"
      >
        İçeriğe geç
      </a>
      <ForumHeader />
      {children}
      <ForumFooter />
      <Suspense fallback={<ForumTabsBar pathname={null} />}>
        <ForumTabs />
      </Suspense>
    </div>
  )
}
