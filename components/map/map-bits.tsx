import { CampIcon } from "@/components/icons/camp-icons"
import { cn } from "@/lib/utils"

/** Zorunlu atıf: © OpenStreetMap katkıcıları + OpenFreeMap (+ OpenMapTiles). Her zaman görünür. */
export function MapAttribution({ className }: { className?: string }) {
  const link = "underline decoration-foreground/30 underline-offset-2 hover:decoration-foreground"
  return (
    <p
      className={cn(
        "pointer-events-auto w-fit rounded-md bg-background/90 px-2 py-1 text-[0.6875rem] leading-tight text-muted-foreground ring-1 ring-border/70",
        className
      )}
    >
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className={link}>
        © OpenStreetMap katkıcıları<span className="sr-only"> (yeni sekmede açılır)</span>
      </a>
      {" · "}
      <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer" className={link}>
        OpenFreeMap<span className="sr-only"> (yeni sekmede açılır)</span>
      </a>
      {" · "}
      <a href="https://www.openmaptiles.org" target="_blank" rel="noopener noreferrer" className={link}>
        OpenMapTiles<span className="sr-only"> (yeni sekmede açılır)</span>
      </a>
    </p>
  )
}

/** Harita işaret açıklaması (masaüstü haritanın köşesinde). */
export function MapLegend({ className }: { className?: string }) {
  const plate = "flex size-6 items-center justify-center rounded-[0.4rem] "
  return (
    <div className={cn("pointer-events-auto rounded-xl border bg-card/95 p-3 text-[0.8125rem] shadow-sm", className)}>
      <p className="mb-2 font-display text-[0.9375rem] font-semibold">Harita işaretleri</p>
      <ul className="grid gap-1.5">
        <li className="flex items-center gap-2">
          <span className={cn(plate, "bg-primary text-primary-foreground")}>
            <CampIcon name="tent" className="size-4" />
          </span>
          Ücretli çadır alanı
        </li>
        <li className="flex items-center gap-2">
          <span className={cn(plate, "bg-ember text-ember-foreground")}>
            <CampIcon name="caravan" className="size-4" />
          </span>
          Ücretsiz karavan alanı
        </li>
        <li className="flex items-center gap-2">
          <span className={cn(plate, "border-[1.5px] border-primary bg-background text-primary")}>
            <CampIcon name="tent" className="size-4" />
          </span>
          Ücreti bilinmiyor
        </li>
        <li className="flex items-center gap-2">
          <span className={cn(plate, "rounded-full bg-primary font-display text-xs font-bold text-primary-foreground")}>12</span>
          Yakın alanlar, dokununca açılır
        </li>
      </ul>
    </div>
  )
}
