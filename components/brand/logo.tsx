import Link from "next/link"

import { cn } from "@/lib/utils"

/** Patika işareti: yeşil zemin üstünde beyaz çubuk (yürüyüş yollarındaki boya işareti) + üstte sarı nokta. */
export function LogoMark({
  className,
  ...props
}: React.ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
      {...props}
    >
      <rect x="6" y="2" width="20" height="28" rx="6" fill="currentColor" />
      <rect x="6" y="13" width="20" height="8" fill="var(--background)" />
      <circle cx="16" cy="7.4" r="2.2" fill="var(--ember)" />
    </svg>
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
          "font-display font-bold tracking-tight",
          size === "lg" ? "text-3xl" : "text-[1.375rem] leading-none"
        )}
      >
        Campinly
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
        "-mx-1 rounded-md px-1 py-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      )}
    >
      {content}
    </Link>
  )
}
