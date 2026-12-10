import { PALETTES, type MapTheme } from "./colors"

/**
 * Harita işaretleri (canvas ile çizilir): Campinly logosunun kendisi (app/icon.svg, 32×32 görünüm kutusu).
 *  - Pin: logo; iç dolgu ücrete göre (ücretli = ladin yeşili, ücretsiz = ember, bilinmiyor = kâğıt), çizgiler
 *    dolguya göre açık/koyu, ortadaki nokta ember (ember dolguda kâğıt).
 *  - Seçili pin: büyük logo, altında kot halkaları.
 *  - Küme: yeşil logo + başın sağ üstünde sayı etiketi (Bricolage Grotesque).
 */
export type ImageData2 = { width: number; height: number; data: Uint8ClampedArray; pixelRatio: number }

export const PIN_W = 40
export const PIN_H = 46
/** Pin ucunun görsel altından uzaklığı (px). icon-offset olarak kullanılır. */
export const PIN_TIP_FROM_BOTTOM = 7

type Fee = "free" | "paid" | "unk"
type Kind = "tent" | "van"

// Logo yolları (app/icon.svg ile aynı). Uç noktası (15.5, 29.4).
const LOGO_OUTER =
  "M22.2 20.6 15.5 29.4 7.3 16.8C6.7 15.4 6.3 14 6.3 12.4 6.2 7.5 10.2 3.7 15.7 3.7 20.6 3.7 24.6 6.4 25.4 10 25.7 11.4 25.5 12.8 24.8 14.1L22.3 13.4"
const LOGO_INNER = "M20.4 12.2C20.1 10 18.2 8.4 15.7 8.4 12.8 8.4 10.8 10.4 11 13L12 18.2C12.4 20 13.8 21.2 15.5 21.2 17 21.2 18.3 20.4 18.9 19.2"
const LOGO_NOTCH = "M22.3 13.4 20.6 20.2"
const LOGO_TIP = { x: 15.5, y: 29.4 }
const LOGO_DOT = { x: 15.6, y: 14.8, r: 2.3 }

type LogoColors = { fill: string; line: string; dot: string; halo: string; shadow: number }

/** Logoyu, ucu (tipX, tipY) noktasına gelecek biçimde s ölçeğiyle çizer. */
function drawLogo(ctx: CanvasRenderingContext2D, tipX: number, tipY: number, s: number, c: LogoColors) {
  ctx.save()
  ctx.translate(tipX - LOGO_TIP.x * s, tipY - LOGO_TIP.y * s)
  ctx.scale(s, s)
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  const silhouette = new Path2D(LOGO_OUTER + "Z")
  // hale + gölge
  ctx.save()
  ctx.shadowColor = `rgba(8, 24, 16, ${c.shadow})`
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2
  ctx.strokeStyle = c.halo
  ctx.lineWidth = 5.5 / s + 1.9
  ctx.stroke(silhouette)
  ctx.fillStyle = c.halo
  ctx.fill(silhouette)
  ctx.restore()
  // dolgu
  ctx.fillStyle = c.fill
  ctx.strokeStyle = c.fill
  ctx.lineWidth = 1.9
  ctx.stroke(silhouette)
  ctx.fill(silhouette)
  // logo çizgileri
  ctx.strokeStyle = c.line
  ctx.lineWidth = 1.9
  ctx.stroke(new Path2D(LOGO_OUTER))
  ctx.stroke(new Path2D(LOGO_INNER))
  ctx.lineWidth = 1.5
  ctx.stroke(new Path2D(LOGO_NOTCH))
  ctx.fillStyle = c.dot
  ctx.beginPath()
  ctx.arc(LOGO_DOT.x, LOGO_DOT.y, LOGO_DOT.r, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function feeColors(theme: MapTheme, fee: Fee): Omit<LogoColors, "halo" | "shadow"> {
  const p = PALETTES[theme]
  if (fee === "paid") return { fill: p.primary, line: p.primaryOn, dot: p.ember }
  if (fee === "free") return { fill: p.ember, line: p.emberOn, dot: p.paper }
  return { fill: p.paper, line: p.primary, dot: p.ember }
}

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

export function drawPin(theme: MapTheme, kind: Kind, fee: Fee, dpr: number): ImageData2 {
  void kind // tür, logoda gösterilmez (süzgeç çipleri ve kart gösterir)
  const p = PALETTES[theme]
  const { canvas, ctx } = makeCanvas(PIN_W, PIN_H, dpr)
  drawLogo(ctx, PIN_W / 2, PIN_H - PIN_TIP_FROM_BOTTOM, 1.22, { ...feeColors(theme, fee), halo: p.paper, shadow: 0.38 })
  return finish(canvas, ctx, dpr)
}

export const SEL_W = 72
export const SEL_H = 110

/** Seçili pin: görselin MERKEZİ pin ucudur (icon-anchor: center). Altta kot halkaları. */
export function drawSelectedPin(theme: MapTheme, kind: Kind, fee: Fee, dpr: number): ImageData2 {
  void kind
  const p = PALETTES[theme]
  const { canvas, ctx } = makeCanvas(SEL_W, SEL_H, dpr)
  const cx = SEL_W / 2
  const tipY = SEL_H / 2
  ctx.lineWidth = 1.6
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = p.ember
    ctx.globalAlpha = 0.85 - i * 0.25
    ctx.beginPath()
    ctx.ellipse(cx, tipY, 9 + i * 8, 4.5 + i * 4, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  drawLogo(ctx, cx, tipY, 1.65, { ...feeColors(theme, fee), halo: p.paper, shadow: 0.45 })
  return finish(canvas, ctx, dpr)
}

/** Küme: yeşil logo + başın sağ üstünde sayı etiketi. Ucu görselin altından PIN_TIP_FROM_BOTTOM yukarıda. */
export function drawCairn(theme: MapTheme, label: string, family: string, dpr: number): ImageData2 {
  const p = PALETTES[theme]
  const big = /k$/i.test(label) || Number(label) >= 100
  const mid = !big && Number(label) >= 10
  const s = big ? 1.6 : mid ? 1.5 : 1.4
  const font = `700 12px ${family}`
  const measure = document.createElement("canvas").getContext("2d")!
  measure.font = font
  const pillH = 18
  const pillW = Math.max(pillH, Math.ceil(measure.measureText(label).width) + 11)
  // Etiket, logonun baş kısmının sağ üstüne biner. Görsel yatayda uca göre simetrik olmalı (icon-anchor: bottom).
  const pillX = (20.5 - LOGO_TIP.x) * s // uca göre
  const half = Math.ceil(Math.max(pillX + pillW + 2, (25.7 - LOGO_TIP.x) * s + 5))
  const W = half * 2
  const H = Math.ceil((LOGO_TIP.y - 3.7) * s + PIN_TIP_FROM_BOTTOM + 8)
  const { canvas, ctx } = makeCanvas(W, H, dpr)
  const tipX = W / 2
  const tipY = H - PIN_TIP_FROM_BOTTOM
  drawLogo(ctx, tipX, tipY, s, { fill: p.primary, line: p.primaryOn, dot: p.ember, halo: p.paper, shadow: 0.32 })
  // sayı etiketi
  const py = tipY - (LOGO_TIP.y - 4.5) * s
  const px = tipX + pillX
  ctx.beginPath()
  ctx.roundRect(px, py, pillW, pillH, pillH / 2)
  ctx.fillStyle = p.paper
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = p.primary
  ctx.stroke()
  ctx.fillStyle = p.primary
  ctx.font = font
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText(label, px + pillW / 2, py + pillH / 2 + 0.5)
  return finish(canvas, ctx, dpr)
}
