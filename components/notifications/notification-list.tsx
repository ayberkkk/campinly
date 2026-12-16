import { ImageOff, MapPinCheck, MapPinX, MessageSquareQuote, MessageSquareReply, MessagesSquare, TriangleAlert, type LucideIcon } from "lucide-react"

import { RelativeTime } from "@/components/forum/relative-time"
import { openNotificationAction } from "@/lib/actions/notifications"
import type { NotificationItem } from "@/lib/services/notifications"
import { cn } from "@/lib/utils"

const ICONS: Record<NotificationItem["type"], LucideIcon> = {
  TOPIC_REPLY: MessagesSquare,
  QUOTE: MessageSquareQuote,
  REVIEW_REPLY: MessageSquareReply,
  MOD_WARNING: TriangleAlert,
  PHOTO_REJECTED: ImageOff,
  SUGGESTION_APPROVED: MapPinCheck,
  SUGGESTION_REJECTED: MapPinX,
  CAMPSITE_EDIT_APPROVED: MapPinCheck,
  CAMPSITE_EDIT_REJECTED: MapPinX,
  CLAIM_APPROVED: MapPinCheck,
  CLAIM_REJECTED: MapPinX,
}

/** İleti metni; kalın olan yalnızca kim. Silinmiş hedef: "Bu içerik kaldırıldı". */
function Sentence({ n }: { n: NotificationItem }) {
  // Moderasyon bildirimleri: kaldırılmış hedef kavramı yok; moderatör kimliği gösterilmez.
  if (n.type === "MOD_WARNING")
    return (
      <>
        <strong className="font-semibold">Moderatörlerden uyarı:</strong> {n.message}
      </>
    )
  if (n.type === "PHOTO_REJECTED")
    return (
      <>
        {n.subject ? <>“{n.subject}” için yüklediğin fotoğraf yayınlanmadı</> : <>Yüklediğin fotoğraf yayınlanmadı</>}
        {n.message ? <>: {n.message}</> : null}
      </>
    )
  if (n.type === "SUGGESTION_APPROVED")
    return (
      <>
        {n.subject ? <>“{n.subject}” kamp önerin onaylandı ve yayında</> : <>Kamp önerin onaylandı ve yayında</>}
      </>
    )
  if (n.type === "SUGGESTION_REJECTED")
    return (
      <>
        {n.subject ? <>“{n.subject}” kamp önerin yayınlanmadı</> : <>Kamp önerin yayınlanmadı</>}
        {n.message ? <>: {n.message}</> : null}
      </>
    )
  if (n.type === "CAMPSITE_EDIT_APPROVED") return <>{n.subject ? `“${n.subject}” için` : "Bir kamp için"} gönderdiğin bilgiler incelendi ve onaylandı. Teşekkürler!</>
  if (n.type === "CAMPSITE_EDIT_REJECTED")
    return (
      <>
        {n.subject ? `“${n.subject}” için` : "Bir kamp için"} gönderdiğin bilgiler yayınlanmadı{n.message ? <>: {n.message}</> : null}
      </>
    )
  if (n.type === "CLAIM_APPROVED") return <>{n.subject ? `“${n.subject}” kampının` : "Bir kampın"} işletmecisi olarak onaylandın.</>
  if (n.type === "CLAIM_REJECTED")
    return (
      <>
        {n.subject ? `“${n.subject}” için` : "Bir kamp için"} işletme başvurun onaylanmadı{n.message ? <>: {n.message}</> : null}
      </>
    )
  const who = <strong className="font-semibold">{n.actor?.displayName ?? "Silinmiş üye"}</strong>
  if (n.removed || !n.subject) return <>Bu içerik kaldırıldı</>
  if (n.type === "QUOTE")
    return (
      <>
        {who} iletini alıntıladı: “{n.subject}”
      </>
    )
  if (n.type === "REVIEW_REPLY")
    return (
      <>
        {who}, “{n.subject}” yorumuna yanıt yazdı
      </>
    )
  return (
    <>
      {who}, takip ettiğin “{n.subject}” konusuna yanıt yazdı
    </>
  )
}

function Row({ n }: { n: NotificationItem }) {
  const Icon = ICONS[n.type]
  const inner = (
    <>
      <span
        aria-hidden="true"
        className={cn("mt-0.5 grid size-9 shrink-0 place-items-center rounded-full", n.read ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground")}
      >
        <Icon className="size-[1.125rem]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block break-words text-[0.9375rem] leading-snug", n.removed && "text-muted-foreground")}>
          {!n.read ? <span className="sr-only">Okunmamış: </span> : null}
          <Sentence n={n} />
        </span>
        <RelativeTime iso={n.createdAt} withTime className="mt-1 block text-sm text-muted-foreground" />
      </span>
      {!n.read ? <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full bg-primary" /> : null}
    </>
  )
  const base = "flex w-full items-start gap-3 p-3.5 text-left"
  // Bağlantısız (kaldırılmış) bildirim eylem değildir; yine de okunmamışsa açılınca okundu sayılır.
  return (
    <li className={cn(!n.read && "bg-accent/50")}>
      {n.href === null && n.read ? (
        <div className={base}>{inner}</div>
      ) : (
        <form action={openNotificationAction.bind(null, n.id)}>
          <button
            type="submit"
            className={cn(base, "min-h-14 cursor-pointer outline-none transition-colors duration-150 hover:bg-accent/70 active:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset")}
          >
            {inner}
          </button>
        </form>
      )}
    </li>
  )
}

export function NotificationList({ items }: { items: NotificationItem[] }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {items.map((n) => (
        <Row key={n.id} n={n} />
      ))}
    </ul>
  )
}
