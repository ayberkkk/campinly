"use client"

import { Fragment, useId, useState } from "react"

import { cn } from "@/lib/utils"

/**
 * Geniş ekranda solda sorular, sağda seçili cevap; dar ekranda cevap sorunun altında açılır (tek DOM, yalnızca ızgara yeri değişir).
 * Hep bir cevap açıktır. Bütün cevaplar HTML'dedir; kapalı olanlar `hidden`.
 */
export function FaqPanes({ items }: { items: { q: string; a: string }[] }) {
  const id = useId()
  const [open, setOpen] = useState(0)
  return (
    <div className="mt-8 grid gap-y-1 lg:grid-cols-[1fr_1.1fr] lg:gap-x-12" style={{ "--n": items.length + 1, gridTemplateRows: `repeat(${items.length}, auto)` } as React.CSSProperties}>
      {items.map((it, i) => {
        const on = i === open
        return (
          <Fragment key={i}>
            <h3 className="lg:col-start-1">
              <button
                type="button"
                id={`${id}-s${i}`}
                aria-expanded={on}
                aria-controls={`${id}-c${i}`}
                aria-disabled={on}
                onClick={() => setOpen(i)}
                className={cn(
                  "flex min-h-14 w-full items-center rounded-2xl px-4 py-3 text-left font-display text-xl leading-snug font-semibold text-pretty outline-none transition-[background-color,color,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.985] sm:px-5",
                  on ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
                )}
              >
                {it.q}
              </button>
            </h3>
            <div
              id={`${id}-c${i}`}
              role="region"
              aria-labelledby={`${id}-s${i}`}
              hidden={!on}
              className="faq-answer px-4 pt-2 pb-5 sm:px-5 lg:col-start-2 lg:flex lg:min-h-80 lg:flex-col lg:justify-center lg:rounded-3xl lg:bg-secondary lg:p-12 lg:[grid-row:1/span_var(--n)] lg:[&[hidden]]:hidden"
            >
              <p className="max-w-[46ch] text-lg leading-relaxed text-pretty whitespace-pre-line lg:text-2xl lg:leading-[1.5]">{it.a}</p>
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}
