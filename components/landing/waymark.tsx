import { cn } from "@/lib/utils"

/** Küçük patika işareti (yeşil levha, beyaz bant): madde imi ve etiket işareti olarak kullanılır. */
export function Waymark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-block h-5 w-2 shrink-0 overflow-hidden rounded-[3px] bg-primary", className)}>
      <span className="waymark-bar absolute inset-x-0 top-1/2 h-[40%] min-h-2 -translate-y-1/2 bg-background" />
    </span>
  )
}
