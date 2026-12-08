import { ICON_PATHS } from "@/lib/ui/icon-paths"
import { PALETTES, type MapTheme } from "./colors"

/**
 * Harita işaretleri (canvas ile çizilir; özgün):
 *  - Pin: "tabela" biçimi (aşağı sivri levha). Gövde ücrete göre: ücretli = ladin yeşili,
 *    ücretsiz = ember, bilinmiyor = kâğıt + çizgi. İçinde çadır ya da karavan.
 *  - Seçili pin: büyük, altında kot halkaları.
 *  - Küme: taş yığını (cairn), alttaki taşın üstünde sayı (Zilla Slab).
 */
export type ImageData2 = { width: number; height: number; data: Uint8ClampedArray; pixelRatio: number }

export const PIN_W = 40
export const PIN_H = 46
/** Pin ucunun görsel altından uzaklığı (px). icon-offset olarak kullanılır. */
export const PIN_TIP_FROM_BOTTOM = 7

type Fee = "free" | "paid" | "unk"
type Kind = "tent" | "van"

function makeCanvas(w: number, h: number, dpr: number) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  ctx.scale(dpr, dpr)
  return { canvas, ctx }
}

function finish(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, dpr: number): ImageData2 {
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { width: img.width, height: img.height, data: img.data, pixelRatio: dpr }
}

function glyph(ctx: CanvasRenderingContext2D, names: readonly string[], cx: number, cy: number, size: number, color: string, lw: number) {
  ctx.save()
  const s = size / 24
  ctx.translate(cx - size / 2, cy - size / 2)
  ctx.scale(s, s)
  ctx.strokeStyle = color
  ctx.lineWidth = lw / s
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  for (const d of names) ctx.stroke(new Path2D(d))
  ctx.restore()
}

function plaque(ctx: CanvasRenderingContext2D, ox: number, oy: number, k: number) {
  // Köşeleri yuvarlak, aşağı sivri levha. Yuvarlatma için kalın yuvarlak birleşimli çizgi kullanılır.
  const pts = [
    [-10, -13],
    [10, -13],
    [10, 2],
    [0, 14],
    [-10, 2],
  ]
  const path = new Path2D()
  pts.forEach(([x, y], i) => {
    const px = ox + x * k
    const py = oy + y * k
    if (i === 0) path.moveTo(px, py)
    else path.lineTo(px, py)
  })
  path.closePath()
  return path
}

export function drawPin(theme: MapTheme, kind: Kind, fee: Fee, dpr: number): ImageData2 {
  const p = PALETTES[theme]
  const { canvas, ctx } = makeCanvas(PIN_W, PIN_H, dpr)
  const cx = PIN_W / 2
  // Levhanın ucu: oy + 14 + 4.5 (yuvarlatma). Görselin altından PIN_TIP_FROM_BOTTOM yukarıda.
  const tipY = PIN_H - PIN_TIP_FROM_BOTTOM
  const oy = tipY - 14 - 4.5
  const path = plaque(ctx, cx, oy, 1)

  const body = fee === "free" ? p.ember : fee === "paid" ? p.primary : p.paper
  const glyphColor = fee === "free" ? p.emberOn : fee === "paid" ? p.primaryOn : p.primary

  ctx.lineJoin = "round"
  // gölge + kâğıt halesi
  ctx.save()
  ctx.shadowColor = "rgba(8, 24, 16, 0.38)"
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2
  ctx.strokeStyle = p.paper
  ctx.lineWidth = 12.5
  ctx.stroke(path)
  ctx.fillStyle = p.paper
  ctx.fill(path)
  ctx.restore()
  // gövde
  ctx.lineWidth = 9
  ctx.strokeStyle = fee === "unk" ? p.primary : body
  ctx.stroke(path)
  ctx.fillStyle = body
  if (fee === "unk") {
    ctx.lineWidth = 6
    ctx.strokeStyle = body
    ctx.stroke(path)
  }
  ctx.fill(path)
  glyph(ctx, ICON_PATHS[kind === "van" ? "caravan" : "tent"], cx, oy - 2, 17, glyphColor, 1.9)
  return finish(canvas, ctx, dpr)
}

export const SEL_W = 72
export const SEL_H = 110

/** Seçili pin: görselin MERKEZİ pin ucudur (icon-anchor: center). Altta kot halkaları. */
export function drawSelectedPin(theme: MapTheme, kind: Kind, fee: Fee, dpr: number): ImageData2 {
  const p = PALETTES[theme]
  const { canvas, ctx } = makeCanvas(SEL_W, SEL_H, dpr)
  const cx = SEL_W / 2
  const tipY = SEL_H / 2
  // kot halkaları
  ctx.lineWidth = 1.6
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = p.ember
    ctx.globalAlpha = 0.85 - i * 0.25
    ctx.beginPath()
    ctx.ellipse(cx, tipY, 9 + i * 8, 4.5 + i * 4, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const k = 1.3
  const oy = tipY - (14 + 4.5) * k
  const path = plaque(ctx, cx, oy, k)
  const body = fee === "free" ? p.ember : fee === "paid" ? p.primary : p.paper
  const glyphColor = fee === "free" ? p.emberOn : fee === "paid" ? p.primaryOn : p.primary
  ctx.lineJoin = "round"
  ctx.save()
  ctx.shadowColor = "rgba(8, 24, 16, 0.4)"
  ctx.shadowBlur = 6
  ctx.shadowOffsetY = 3
  ctx.strokeStyle = p.ink
  ctx.lineWidth = 12.5 * k
  ctx.stroke(path)
  ctx.fillStyle = p.ink
  ctx.fill(path)
  ctx.restore()
  ctx.strokeStyle = p.paper
  ctx.lineWidth = 10 * k
  ctx.stroke(path)
  ctx.fillStyle = p.paper
  ctx.fill(path)
  ctx.strokeStyle = body
  ctx.lineWidth = 7.5 * k
  ctx.stroke(path)
  ctx.fillStyle = body
  ctx.fill(path)
  glyph(ctx, ICON_PATHS[kind === "van" ? "caravan" : "tent"], cx, oy - 2 * k, 17 * k, glyphColor, 1.9)
  return finish(canvas, ctx, dpr)
}

function stone(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, rot: number) {
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2)
}

/** Küme: taş yığını. `label`: "12", "1.2k" gibi. */
export function drawCairn(theme: MapTheme, label: string, family: string, dpr: number): ImageData2 {
  const p = PALETTES[theme]
  const big = /k$/i.test(label) || Number(label) >= 100
  const mid = !big && Number(label) >= 10
  const rx = big ? 25 : mid ? 22 : 19
  const ry = big ? 17 : mid ? 15 : 13.5
  const W = rx * 2 + 14
  const H = ry * 2 + 40
  const { canvas, ctx } = makeCanvas(W, H, dpr)
  const cx = W / 2
  const baseY = H - ry - 5
  const midY = baseY - ry - 5
  const topY = midY - 9.5

  const draw = (x: number, y: number, a: number, b: number, rot: number, fill: string) => {
    ctx.save()
    ctx.shadowColor = "rgba(8, 24, 16, 0.3)"
    ctx.shadowBlur = 3
    ctx.shadowOffsetY = 1.5
    stone(ctx, x, y, a, b, rot)
    ctx.lineWidth = 5
    ctx.strokeStyle = p.paper
    ctx.stroke()
    ctx.restore()
    stone(ctx, x, y, a, b, rot)
    ctx.fillStyle = fill
    ctx.fill()
  }
  draw(cx + 1, topY, 6.5, 4.8, -0.25, p.primary)
  draw(cx - 2, midY, rx * 0.56, ry * 0.5, 0.18, p.primary)
  draw(cx, baseY, rx, ry, -0.04, p.primary)
  // kot halkası (patika işareti gibi)
  ctx.save()
  ctx.setLineDash([2.5, 3])
  ctx.lineWidth = 1.2
  ctx.strokeStyle = p.primaryOn
  ctx.globalAlpha = 0.55
  stone(ctx, cx, baseY, rx - 3.5, ry - 3.5, -0.04)
  ctx.stroke()
  ctx.restore()
  ctx.fillStyle = p.primaryOn
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.font = `700 ${big ? 17 : 16}px ${family}`
  ctx.fillText(label, cx, baseY + 0.5)
  return finish(canvas, ctx, dpr)
}
