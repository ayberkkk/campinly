/** Rota haritasının kısa işaret açıklaması (haritanın altında, atıfla birlikte). */
export function RouteMapLegend({ widthKm, hasVia, hasNights }: { widthKm: number; hasVia: boolean; hasNights: boolean }) {
  const dot = "flex size-4 shrink-0 items-center justify-center rounded-full text-[0.625rem] leading-none font-bold"
  return (
    <ul aria-label="Harita açıklaması" className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 py-1 text-xs text-muted-foreground">
      <li className="flex items-center gap-1 max-lg:hidden">
        <span aria-hidden="true" className={`${dot} bg-primary text-primary-foreground`}>A</span>
        Başlangıç
      </li>
      {hasVia ? (
        <li className="flex items-center gap-1 max-lg:hidden">
          <span aria-hidden="true" className={`${dot} bg-primary text-primary-foreground`}>1</span>
          Uğrak
        </li>
      ) : null}
      <li className="flex items-center gap-1 max-lg:hidden">
        <span aria-hidden="true" className={`${dot} bg-ember text-ember-foreground`}>B</span>
        Varış
      </li>
      <li className="flex items-center gap-1">
        <span aria-hidden="true" className="h-3 w-4 shrink-0 rounded-sm border border-dashed border-primary/60 bg-primary/12" />
        İki yanda {widthKm} km
      </li>
      {hasNights ? (
        <li className="flex items-center gap-1">
          <span aria-hidden="true" className="h-3 w-4 shrink-0 rounded-sm bg-foreground" />
          Gece konaklaması
        </li>
      ) : null}
    </ul>
  )
}
