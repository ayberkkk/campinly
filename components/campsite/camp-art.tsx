import { CampIcon } from "@/components/icons/camp-icons"
import type { CampsiteKind } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Fotoğrafı olmayan kamp için sade yer tutucu: tür ikonu. (Kot çizgileri yalnızca ana sayfa, giriş ve 404'te.) */
export function CampArt({ kind, className }: { kind: CampsiteKind; className?: string }) {
  return (
    <div className={cn("relative isolate overflow-hidden bg-secondary", className)} aria-hidden="true">
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-background/90 text-primary ring-1 ring-border">
          <CampIcon name={kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-6" />
        </span>
      </span>
    </div>
  )
}
