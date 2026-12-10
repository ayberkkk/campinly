import { X } from "lucide-react"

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
        <div className="flex items-center gap-2 border-t pt-2.5">
          {/* Küme işareti: haritadakinin aynısı (yeşil logo + sayı etiketi) */}
          <span aria-hidden="true" className="relative inline-flex h-8 w-9 shrink-0">
            <svg viewBox="0 0 32 32" className="size-8 text-primary-foreground">
              <path
                d="M22.2 20.6 15.5 29.4 7.3 16.8C6.7 15.4 6.3 14 6.3 12.4 6.2 7.5 10.2 3.7 15.7 3.7 20.6 3.7 24.6 6.4 25.4 10 25.7 11.4 25.5 12.8 24.8 14.1L22.3 13.4Z"
                className="fill-primary stroke-primary"
                strokeWidth={1.9}
                strokeLinejoin="round"
              />
              <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.9}>
                <path d="M22.2 20.6 15.5 29.4 7.3 16.8C6.7 15.4 6.3 14 6.3 12.4 6.2 7.5 10.2 3.7 15.7 3.7 20.6 3.7 24.6 6.4 25.4 10 25.7 11.4 25.5 12.8 24.8 14.1L22.3 13.4" />
                <path d="M20.4 12.2C20.1 10 18.2 8.4 15.7 8.4 12.8 8.4 10.8 10.4 11 13L12 18.2C12.4 20 13.8 21.2 15.5 21.2 17 21.2 18.3 20.4 18.9 19.2" />
                <path d="M22.3 13.4 20.6 20.2" strokeWidth={1.5} />
              </g>
              <circle cx={15.6} cy={14.8} r={2.3} className="fill-ember" />
            </svg>
            <span className="absolute -top-0.5 -right-0.5 rounded-full border border-primary bg-background px-1 font-display text-[0.625rem] leading-[0.9rem] font-bold text-primary tabular-nums">
              12
            </span>
          </span>
          Yakın alanlar bir arada. Dokununca açılır.
        </div>
      </div>
    </div>
  )
}
