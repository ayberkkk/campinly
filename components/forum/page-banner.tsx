import type { ReactNode } from "react"

/** Kategori, konu ve form sayfalarının gece zeminli başlık bloğu. */
export function ForumBanner({ crumbs, title, children }: { crumbs: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="forum-night rounded-3xl px-5 pt-3 pb-6 sm:px-8 sm:pt-5 sm:pb-8">
      {crumbs}
      <div className="mt-2">{title}</div>
      {children}
    </header>
  )
}
