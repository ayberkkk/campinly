import Link from "next/link"

import { cn } from "@/lib/utils"

/** Çadır + kot çizgisi + kıvılcım. Özgün, tek renk (currentColor) + ember vurgusu. */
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
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        fill="currentColor"
        d="M3.4 23.5 14.9 6.8a1.3 1.3 0 0 1 2.2 0l11.5 16.7a1 1 0 0 1-.8 1.5H4.2a1 1 0 0 1-.8-1.5ZM16 14.6 11.6 25h8.8L16 14.6Z"
      />
      <path
        d="M2.5 28.6c3-1.7 5.6-1.7 8.5 0s5.6 1.7 8.5 0 5.6-1.7 8.5 0"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="25.8" cy="7.6" r="2.3" fill="var(--ember)" />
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
