import Link from "next/link"

import { cn } from "@/lib/utils"

/**
 * Logo işareti: dış hat konum pini, içteki halka karabina gövdesi (aynı zamanda "C"), sağda karabina kapısı.
 * Ortadaki sarı nokta, yazıdaki "i" harfinin noktasıyla aynıdır. Aynısı app/icon.svg.
 */
export function LogoMark({
  className,
  ...props
}: React.ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
      {...props}
    >
      <path d="M22.2 20.6 15.5 29.4 7.3 16.8C6.7 15.4 6.3 14 6.3 12.4 6.2 7.5 10.2 3.7 15.7 3.7 20.6 3.7 24.6 6.4 25.4 10 25.7 11.4 25.5 12.8 24.8 14.1L22.3 13.4" />
      <path d="M20.4 12.2C20.1 10 18.2 8.4 15.7 8.4 12.8 8.4 10.8 10.4 11 13L12 18.2C12.4 20 13.8 21.2 15.5 21.2 17 21.2 18.3 20.4 18.9 19.2" />
      <path d="M22.3 13.4 20.6 20.2" strokeWidth="1.5" />
      <circle cx="15.6" cy="14.8" r="2.3" fill="var(--ember)" stroke="none" />
    </svg>
  )
}

/** "Campinly" yazısı; "i" noktası logodaki sarı nokta. Ekran okuyucu düz "Campinly" okur. */
function Wordmark() {
  return (
    <>
      <span aria-hidden="true">
        Camp
        <span className="relative inline-block">
          ı
          <span className="absolute top-[0.12em] left-1/2 size-[0.19em] -translate-x-1/2 rounded-full bg-ember" />
        </span>
        nly
      </span>
      <span className="sr-only">Campinly</span>
    </>
  )
}

export function Logo({
  className,
  href = "/",
  size = "default",
}: {
  className?: string
  href?: string | null
  size?: "default" | "lg"
}) {
  const content = (
    <>
      <LogoMark className={size === "lg" ? "size-10" : "size-7"} />
      <span
        className={cn(
          "font-display font-bold tracking-tight whitespace-nowrap",
          size === "lg" ? "text-3xl" : "text-[1.375rem] leading-none"
        )}
      >
        <Wordmark />
      </span>
    </>
  )
  const base = cn("inline-flex items-center gap-2 text-primary", className)
  if (href === null) return <span className={base}>{content}</span>
  return (
    <Link
      href={href}
      aria-label="Campinly ana sayfa"
      className={cn(
        base,
        "-mx-1 min-h-11 rounded-md px-1 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      )}
    >
      {content}
    </Link>
  )
}
