/** DESIGN.md oklch token'larını MapLibre'nin anladığı hex'e çevirir (MapLibre oklch() okumaz). */
export type MapTheme = "light" | "dark"

function lin2srgb(x: number) {
  const c = Math.min(1, Math.max(0, x))
  return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

export function oklch(l: number, c: number, h: number, alpha = 1): string {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr)
  const b = c * Math.sin(hr)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const L = l_ ** 3
  const M = m_ ** 3
  const S = s_ ** 3
  const r = lin2srgb(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S)
  const g = lin2srgb(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S)
  const bl = lin2srgb(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  const hex = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0")
  const base = `#${hex(r)}${hex(g)}${hex(bl)}`
  return alpha < 1 ? `${base}${hex(alpha)}` : base
}

export type MapPalette = {
  paper: string
  paperEdge: string
  wood: string
  grass: string
  park: string
  wetland: string
  sand: string
  ice: string
  urban: string
  building: string
  water: string
  waterLine: string
  roadMinor: string
  roadMinorCasing: string
  roadMajor: string
  roadMajorCasing: string
  rail: string
  trail: string
  boundary: string
  label: string
  labelStrong: string
  labelWater: string
  halo: string
  // işaretler
  ink: string
  primary: string
  primaryOn: string
  ember: string
  emberOn: string
  me: string
}

// Açık: "Patika" (beyaz kâğıt, ladin yeşili, patika işareti sarısı; globals.css ile aynı aile)
const LIGHT: MapPalette = {
  paper: oklch(0.985, 0.004, 120),
  paperEdge: oklch(0.92, 0.01, 130),
  wood: oklch(0.91, 0.045, 150),
  grass: oklch(0.955, 0.03, 135),
  park: oklch(0.935, 0.045, 145),
  wetland: oklch(0.925, 0.03, 175),
  sand: oklch(0.955, 0.035, 95),
  ice: oklch(0.985, 0.006, 200),
  urban: oklch(0.96, 0.004, 100),
  building: oklch(0.93, 0.006, 100),
  water: oklch(0.86, 0.05, 228),
  waterLine: oklch(0.78, 0.07, 232),
  roadMinor: oklch(1, 0, 0),
  roadMinorCasing: oklch(0.9, 0.008, 110),
  roadMajor: oklch(0.96, 0.05, 92),
  roadMajorCasing: oklch(0.82, 0.07, 88),
  rail: oklch(0.74, 0.015, 150),
  trail: oklch(0.45, 0.1, 155),
  boundary: oklch(0.58, 0.05, 150),
  label: oklch(0.42, 0.03, 160),
  labelStrong: oklch(0.26, 0.035, 163),
  labelWater: oklch(0.45, 0.09, 235),
  halo: oklch(1, 0, 0, 0.92),
  ink: oklch(0.22, 0.025, 165),
  primary: oklch(0.4, 0.09, 156),
  primaryOn: oklch(0.99, 0.004, 150),
  ember: oklch(0.83, 0.16, 88),
  emberOn: oklch(0.25, 0.05, 85),
  me: oklch(0.5, 0.12, 240),
}

// Koyu: nötr gece
const DARK: MapPalette = {
  paper: oklch(0.2, 0.01, 165),
  paperEdge: oklch(0.28, 0.012, 165),
  wood: oklch(0.255, 0.04, 155),
  grass: oklch(0.235, 0.028, 150),
  park: oklch(0.25, 0.038, 150),
  wetland: oklch(0.245, 0.03, 175),
  sand: oklch(0.275, 0.025, 95),
  ice: oklch(0.3, 0.012, 200),
  urban: oklch(0.24, 0.01, 160),
  building: oklch(0.27, 0.012, 150),
  water: oklch(0.3, 0.06, 232),
  waterLine: oklch(0.4, 0.08, 232),
  roadMinor: oklch(0.31, 0.012, 160),
  roadMinorCasing: oklch(0.18, 0.012, 165),
  roadMajor: oklch(0.43, 0.05, 88),
  roadMajorCasing: oklch(0.23, 0.025, 120),
  rail: oklch(0.42, 0.015, 155),
  trail: oklch(0.78, 0.12, 150),
  boundary: oklch(0.6, 0.04, 150),
  label: oklch(0.74, 0.025, 150),
  labelStrong: oklch(0.92, 0.015, 130),
  labelWater: oklch(0.72, 0.08, 230),
  halo: oklch(0.19, 0.01, 165, 0.88),
  ink: oklch(0.95, 0.008, 150),
  primary: oklch(0.78, 0.12, 150),
  primaryOn: oklch(0.2, 0.02, 165),
  ember: oklch(0.84, 0.15, 88),
  emberOn: oklch(0.22, 0.04, 85),
  me: oklch(0.78, 0.1, 235),
}

export const PALETTES: Record<MapTheme, MapPalette> = { light: LIGHT, dark: DARK }
