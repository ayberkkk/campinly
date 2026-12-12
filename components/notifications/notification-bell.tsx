import Link from "next/link"
import { Bell } from "lucide-react"

/** Başlıktaki zil: okunmamış sayısı rozeti (9+). Sayı sunucuda, istek zamanında hesaplanır. */
export function NotificationBell({ unread }: { unread: number }) {
  const shown = unread > 9 ? "9+" : String(unread)
  const label = unread > 0 ? `Bildirimler, ${unread} okunmamış` : "Bildirimler"
  return (
    <Link
      href="/bildirimler"
      aria-label={label}
      className="relative flex size-11 items-center justify-center rounded-full text-foreground outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95"
    >
      <Bell className="size-5" aria-hidden="true" />
      {unread > 0 ? (
        <span
          aria-hidden="true"
          className="absolute top-1 right-0.5 grid min-w-[1.125rem] place-items-center rounded-full border-2 border-background bg-primary px-1 text-[0.6875rem] leading-none font-bold text-primary-foreground tabular-nums"
          style={{ height: "1.125rem" }}
        >
          {shown}
        </span>
      ) : null}
    </Link>
  )
}
