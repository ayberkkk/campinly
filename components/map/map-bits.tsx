import { X } from "lucide-react"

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

/**
 * Harita işaret açıklaması. İki bağımsız eksen: renk = ücret, simge = tür; küme ayrıca.
 * Masaüstünde haritanın köşesinde, mobilde "İşaretler" düğmesiyle açılır (`onClose` verilirse kapatma düğmesi çıkar).
 */
export function MapLegend({ className, onClose, id }: { className?: string; onClose?: () => void; id?: string }) {
  const swatch = "size-5 shrink-0 rounded-[0.35rem]"
  const group = "font-display text-[0.9375rem] font-semibold"
  return (
    <div id={id} className={cn("pointer-events-auto rounded-xl border bg-card p-3 text-[0.8125rem]", className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-display text-base font-semibold">Harita işaretleri</p>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Açıklamayı kapat"
            className="-m-2 flex size-11 items-center justify-center rounded-full outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
      <div className="grid gap-3">
        <section aria-labelledby={`${id ?? "legend"}-renk`}>
          <p id={`${id ?? "legend"}-renk`} className={cn(group, "mb-1.5")}>
            Renk = ücret
          </p>
          <ul className="grid gap-1.5">
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className={cn(swatch, "bg-primary")} />
              Ücretli
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className={cn(swatch, "bg-ember")} />
              Ücretsiz
            </li>
            <li className="flex items-center gap-2">
              <span aria-hidden="true" className={cn(swatch, "border-[1.5px] border-primary bg-background")} />
              Ücreti bilinmiyor
            </li>
          </ul>
        </section>
        <section aria-labelledby={`${id ?? "legend"}-simge`}>
          <p id={`${id ?? "legend"}-simge`} className={cn(group, "mb-1.5")}>
            Simge = tür
          </p>
          <ul className="grid gap-1.5">
            <li className="flex items-center gap-2">
              <CampIcon name="tent" className="size-5 text-foreground" />
              Çadır alanı
            </li>
            <li className="flex items-center gap-2">
              <CampIcon name="caravan" className="size-5 text-foreground" />
              Karavan alanı
            </li>
          </ul>
        </section>
        <div className="flex items-center gap-2 border-t pt-2.5">
          {/* Küme işareti: haritadaki patika işaretinin aynısı (yeşil levha, beyaz bant, bantta sayı) */}
          <span
            aria-hidden="true"
            className="relative flex h-7 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[0.6rem] bg-primary ring-2 ring-background outline-1 outline-border"
          >
            <span className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 bg-primary-foreground" />
            <span className="relative font-display text-[0.8125rem] leading-none font-bold text-primary tabular-nums">12</span>
          </span>
          Yakın alanlar bir arada. Dokununca açılır.
        </div>
      </div>
    </div>
  )
}
