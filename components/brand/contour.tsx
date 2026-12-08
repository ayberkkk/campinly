import { cn } from "@/lib/utils"

type Peak = { cx: number; cy: number; rings: number; r0: number; step: number; seed: number }

function ringPath(cx: number, cy: number, r: number, seed: number, k: number) {
  const pts: string[] = []
  const n = 64
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2
    // Düşük harmonikli bozulma: kot eğrisi gibi, halkalar büyüdükçe daha dağınık
    const wob =
      1 +
      (0.1 + k * 0.006) * Math.sin(2 * t + seed) +
      (0.06 + k * 0.004) * Math.sin(3 * t + seed * 1.7) +
      0.03 * Math.sin(5 * t + seed * 0.6)
    const x = cx + Math.cos(t) * r * wob * 1.25
    const y = cy + Math.sin(t) * r * wob * 0.85
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
  }
  return pts.join("") + "Z"
}

const DEFAULT_PEAKS: Peak[] = [
  { cx: 300, cy: 190, rings: 11, r0: 18, step: 17, seed: 0.6 },
  { cx: 78, cy: 300, rings: 7, r0: 14, step: 16, seed: 2.4 },
]

/**
 * Topografik kot çizgileri. Sunucuda deterministik üretilir, istemci JS'i yok.
 * Dekoratiftir (aria-hidden). Halkalar sırayla belirir (yalnızca hareket tercihi varsa).
 */
export function ContourLines({
  className,
  peaks = DEFAULT_PEAKS,
  animate = true,
}: {
  className?: string
  peaks?: Peak[]
  animate?: boolean
}) {
  let i = 0
  return (
    <svg
      viewBox="0 0 400 400"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("pointer-events-none text-contour", className)}
    >
      {peaks.map((p, pi) =>
        Array.from({ length: p.rings }, (_, k) => {
          const idx = i++
          return (
            <path
              key={`${pi}-${k}`}
              d={ringPath(p.cx, p.cy, p.r0 + k * p.step, p.seed + k * 0.07, k)}
              stroke="currentColor"
              strokeWidth={k % 4 === 0 ? 1.6 : 0.9}
              strokeOpacity={k % 4 === 0 ? 0.7 : 0.45}
              vectorEffect="non-scaling-stroke"
              className={animate ? "contour-ring" : undefined}
              style={animate ? ({ "--i": idx } as React.CSSProperties) : undefined}
            />
          )
        })
      )}
    </svg>
  )
}
