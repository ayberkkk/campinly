import { LogoMark } from "@/components/brand/logo"
import { cn } from "@/lib/utils"

/** Madde imi ve etiket işareti: sitenin favicon'u (iğne + karabina). */
export function Waymark({ className }: { className?: string }) {
  return <LogoMark className={cn("size-6 text-primary", className)} />
}
