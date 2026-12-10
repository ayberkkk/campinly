"use client"

import { useEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"

export type BarDatum = { label: string; short: string; value: number }

const MARGIN = { top: 20, right: 8, bottom: 26, left: 36 }

function niceMax(v: number) {
  if (v <= 4) return { max: 4, step: 1 }
  const pow = 10 ** Math.floor(Math.log10(v))
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => v / s <= 4) ?? 10 * pow
  return { max: Math.ceil(v / step) * step, step }
}

/**
 * Küçük SVG sütun grafiği (kütüphanesiz). Tek ton (ladin yeşili), eksen etiketli.
 * Değerler fare üstüne gelince/dokununca alttaki satırda görünür; klavye ve ekran okuyucu için gizli tablo eşdeğeri (sütunlar odak durağı değil).
 */
export function BarChart({ title, data, unit = "", height = 180, className }: { title: string; data: BarDatum[]; unit?: string; height?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.floor(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const total = data.reduce((s, d) => s + d.value, 0)
  const peak = Math.max(0, ...data.map((d) => d.value))
  const { max, step } = niceMax(peak)
  const iw = width - MARGIN.left - MARGIN.right
  const ih = height - MARGIN.top - MARGIN.bottom
  const band = iw / Math.max(data.length, 1)
  const bw = Math.max(3, Math.min(20, band * 0.62))
  const y = (v: number) => MARGIN.top + ih - (v / max) * ih
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step)
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(iw / 52)))
  const peakIdx = peak > 0 ? data.findIndex((d) => d.value === peak) : -1
  const shown = active ?? peakIdx

  return (
    <figure className={cn("min-w-0", className)}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span className="font-semibold">{title}</span>
        <span className="text-muted-foreground tabular-nums">Toplam {total.toLocaleString("tr-TR")}{unit}</span>
      </figcaption>
      <div ref={box} className="mt-2">
        {total === 0 ? (
          <div style={{ height }} className="grid place-items-center rounded-lg bg-muted/60 text-sm text-muted-foreground">
            Bu aralıkta veri yok
          </div>
        ) : (
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="block max-w-full overflow-visible">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--input)" : "var(--border)"} shapeRendering="crispEdges" />
                <text x={MARGIN.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted-foreground)" style={{ fontVariantNumeric: "tabular-nums" }}>
                  {t}
                </text>
              </g>
            ))}
            {data.map((d, i) => {
              const cx = MARGIN.left + band * i + band / 2
              const h = Math.max(d.value > 0 ? 2 : 0, y(0) - y(d.value))
              return (
                <g
                  key={d.label}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  // Fare çıkınca temizlenir; dokunmatikte son dokunulan değer görünür kalır
                  onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
                >
                  <title>{`${d.label}: ${d.value}${unit}`}</title>
                  <rect x={MARGIN.left + band * i} y={MARGIN.top} width={band} height={ih} fill="transparent" />
                  <rect className="bar" x={cx - bw / 2} y={y(0) - h} width={bw} height={h} rx={Math.min(3, bw / 2)} fill={shown === i ? "var(--ring)" : "var(--primary)"} />
                  {i % labelEvery === 0 || i === data.length - 1 ? (
                    <text x={cx} y={height - 8} textAnchor="middle" fontSize="11" fill="var(--muted-foreground)">
                      {d.short}
                    </text>
                  ) : null}
                </g>
              )
            })}
          </svg>
        )}
      </div>
      {total > 0 && shown >= 0 ? (
        <p aria-hidden="true" className="mt-1 min-h-5 text-sm text-muted-foreground tabular-nums">
          {data[shown].label}: <strong className="font-semibold text-foreground">{data[shown].value}{unit}</strong>
        </p>
      ) : null}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Gün</th>
            <th scope="col">Değer</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
