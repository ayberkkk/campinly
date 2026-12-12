import Link from "next/link"

import { cn } from "@/lib/utils"

/** Kenar gölgesi: içerik taşıyorsa ilgili kenarda soluk gölge belirir (yalnızca CSS; kaydırma bitince kaybolur). */
const SCROLL_HINT: React.CSSProperties = {
  backgroundImage:
    "linear-gradient(to right, var(--card) 30%, transparent), linear-gradient(to left, var(--card) 30%, transparent), linear-gradient(to right, rgb(0 0 0 / 0.14), transparent), linear-gradient(to left, rgb(0 0 0 / 0.14), transparent)",
  backgroundPosition: "left center, right center, left center, right center",
  backgroundRepeat: "no-repeat",
  backgroundSize: "2.5rem 100%, 2.5rem 100%, 0.875rem 100%, 0.875rem 100%",
  backgroundAttachment: "local, local, scroll, scroll",
}

/**
 * Semantik tablo. Dar ekranda yatay kayar (kap adlı bölge; kaydırılan içerikte odaklanabilir bağlantılar vardır).
 * Tüm satır tıklanabilir olsun diye ilk hücredeki bağlantı `RowLink` ile satırı kaplar (gerçek <a>, klavye/ekran okuyucu uyumlu);
 * satır içindeki diğer bağlantılar `relative z-10` ile üstte kalır.
 */
export function DataTable({ caption, children, className }: { caption: string; children: React.ReactNode; className?: string }) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      style={SCROLL_HINT}
      className={cn("overflow-x-auto overscroll-x-contain rounded-xl border bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className)}
    >
      <table className="w-full min-w-max border-collapse text-left text-[0.9375rem]">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  )
}

export function THead({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-b bg-secondary/60">
      <tr>{children}</tr>
    </thead>
  )
}

export function Th({ children, numeric, className }: { children?: React.ReactNode; numeric?: boolean; className?: string }) {
  return (
    <th scope="col" className={cn("px-4 py-3 text-sm font-semibold whitespace-nowrap text-muted-foreground", numeric && "text-right", className)}>
      {children}
    </th>
  )
}

export function TBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y">{children}</tbody>
}

export function Tr({ children, interactive, className }: { children: React.ReactNode; interactive?: boolean; className?: string }) {
  return (
    <tr className={cn("relative align-middle", interactive && "transition-colors hover:bg-accent/40 has-[a[data-row-link]:focus-visible]:bg-accent/60", className)}>
      {children}
    </tr>
  )
}

/** Satır başlığı hücresi (ilk sütun): ekran okuyucu satırı bununla adlandırır. */
export function Rh({ children, className }: { children?: React.ReactNode; className?: string }) {
  return (
    <th scope="row" className={cn("px-4 py-3 text-left font-normal", className)}>
      {children}
    </th>
  )
}

export function Td({ children, numeric, className }: { children?: React.ReactNode; numeric?: boolean; className?: string }) {
  return <td className={cn("px-4 py-3", numeric && "text-right tabular-nums", className)}>{children}</td>
}

/** Satırın asıl bağlantısı: görünmez katman satırın tamamını kaplar. */
export function RowLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      data-row-link
      className={cn("font-medium outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline", className)}
    >
      {children}
    </Link>
  )
}

/** "N / M kayıt" sayacı: aria-live ile filtre değişince duyurulur. */
export function ResultCount({ shown, total, noun = "kayıt" }: { shown: number; total: number; noun?: string }) {
  return (
    <p id="admin-focus" tabIndex={-1} aria-live="polite" className="text-sm text-muted-foreground tabular-nums outline-none">
      {shown === total ? `${total} ${noun}` : `${total} ${noun} içinden ${shown} gösteriliyor`}
    </p>
  )
}
