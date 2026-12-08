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

// Açık: "harita kâğıdı" (DESIGN.md --background/--primary/--ember ile aynı aile)
const LIGHT: MapPalette = {
  paper: oklch(0.958, 0.014, 112),
  paperEdge: oklch(0.9, 0.02, 120),
  wood: oklch(0.885, 0.05, 148),
  grass: oklch(0.935, 0.04, 128),
  park: oklch(0.915, 0.05, 140),
  wetland: oklch(0.9, 0.035, 175),
  sand: oklch(0.935, 0.045, 92),
  ice: oklch(0.975, 0.01, 200),
  urban: oklch(0.935, 0.012, 95),
  building: oklch(0.905, 0.016, 92),
  water: oklch(0.83, 0.058, 228),
  waterLine: oklch(0.76, 0.075, 232),
  roadMinor: oklch(0.992, 0.004, 110),
  roadMinorCasing: oklch(0.885, 0.016, 110),
  roadMajor: oklch(0.945, 0.045, 88),
  roadMajorCasing: oklch(0.8, 0.05, 82),
  rail: oklch(0.72, 0.02, 150),
  trail: oklch(0.5, 0.12, 50),
  boundary: oklch(0.55, 0.06, 150),
  label: oklch(0.42, 0.035, 158),
  labelStrong: oklch(0.28, 0.04, 160),
  labelWater: oklch(0.45, 0.09, 235),
  halo: oklch(0.972, 0.01, 115, 0.92),
  ink: oklch(0.24, 0.03, 160),
  primary: oklch(0.38, 0.075, 160),
  primaryOn: oklch(0.975, 0.01, 115),
  ember: oklch(0.7, 0.17, 50),
  emberOn: oklch(0.22, 0.03, 50),
  me: oklch(0.5, 0.12, 240),
}

// Koyu: "kamp gecesi"
const DARK: MapPalette = {
  paper: oklch(0.225, 0.027, 165),
  paperEdge: oklch(0.3, 0.03, 162),
  wood: oklch(0.27, 0.05, 158),
  grass: oklch(0.25, 0.038, 152),
  park: oklch(0.265, 0.048, 150),
  wetland: oklch(0.26, 0.035, 175),
  sand: oklch(0.29, 0.03, 95),
  ice: oklch(0.32, 0.015, 200),
  urban: oklch(0.255, 0.022, 160),
  building: oklch(0.285, 0.022, 150),
  water: oklch(0.31, 0.06, 232),
  waterLine: oklch(0.4, 0.08, 232),
  roadMinor: oklch(0.31, 0.02, 160),
  roadMinorCasing: oklch(0.2, 0.022, 165),
  roadMajor: oklch(0.42, 0.05, 82),
  roadMajorCasing: oklch(0.24, 0.03, 120),
  rail: oklch(0.42, 0.02, 155),
  trail: oklch(0.72, 0.12, 55),
  boundary: oklch(0.6, 0.05, 150),
  label: oklch(0.74, 0.035, 150),
  labelStrong: oklch(0.9, 0.02, 130),
  labelWater: oklch(0.72, 0.08, 230),
  halo: oklch(0.2, 0.025, 165, 0.88),
  ink: oklch(0.94, 0.012, 120),
  primary: oklch(0.8, 0.11, 140),
  primaryOn: oklch(0.2, 0.025, 165),
  ember: oklch(0.76, 0.15, 55),
  emberOn: oklch(0.2, 0.03, 50),
  me: oklch(0.78, 0.1, 235),
}

export const PALETTES: Record<MapTheme, MapPalette> = { light: LIGHT, dark: DARK }
