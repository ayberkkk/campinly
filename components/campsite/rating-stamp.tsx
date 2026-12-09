import { formatCount, formatRating } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/**
 * Puan "damgası": çift halkalı, kesik çizgili pafta/parkur işareti. Sayı Bricolage Grotesque.
 * Puan yoksa boş (kesik çizgili) damga ve dürüst bir "Puan yok".
 */
export function RatingStamp({
  avg,
  count,
  size = "md",
  className,
}: {
  avg: number | null
  count?: number
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const has = avg !== null && (count === undefined || count > 0)
  const dim = size === "lg" ? "size-24" : size === "md" ? "size-14" : "size-11"
  const num = size === "lg" ? "text-4xl" : size === "md" ? "text-xl" : "text-base"
  return (
    <div
      className={cn("flex shrink-0 flex-col items-center gap-1", className)}
      role="img"
      aria-label={has ? `Puan ${formatRating(avg)} / 5${count !== undefined ? `, ${formatCount(count)} puan` : ""}` : "Henüz puan yok"}
    >
      <span
        className={cn(
          "relative flex items-center justify-center rounded-full",
          dim,
          has ? "bg-primary text-primary-foreground" : "border border-dashed border-input text-muted-foreground"
        )}
      >
        {has ? (
          <span aria-hidden="true" className="absolute inset-[3px] rounded-full border border-dashed border-primary-foreground/55" />
        ) : null}
        <span aria-hidden="true" className={cn("font-display leading-none font-bold tabular-nums", num)}>
          {has ? formatRating(avg) : "–"}
        </span>
      </span>
      {size !== "sm" ? (
        <span aria-hidden="true" className="text-[0.6875rem] leading-none text-muted-foreground tabular-nums">
          {has ? (count !== undefined ? `${formatCount(count)} puan` : "puan") : "puan yok"}
        </span>
      ) : null}
    </div>
  )
}
