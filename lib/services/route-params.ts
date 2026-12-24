import { z } from "zod"

/** /rota adres parametreleri: nereden, nereye, ugrak (il slug'ı), genislik (km), cadir / karavan / ucretsiz = "1". */
export const ROUTE_WIDTHS = [10, 25, 50] as const
export type RouteWidth = (typeof ROUTE_WIDTHS)[number]
export const DEFAULT_ROUTE_WIDTH: RouteWidth = 25

export type RouteQuery = {
  from: string
  to: string
  via?: string
  widthKm: RouteWidth
  tents?: boolean
  caravans?: boolean
  free?: boolean
}

export type RouteForm = Partial<Omit<RouteQuery, "widthKm">> & { widthKm: RouteWidth }
export type ParsedRoute =
  | { status: "empty"; form: RouteForm }
  | { status: "invalid"; form: RouteForm; message: string }
  | { status: "ok"; form: RouteForm; query: RouteQuery }

type SP = Record<string, string | string[] | undefined>

const slug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional().catch(undefined)
const flag = z.literal("1").optional().catch(undefined)
const schema = z.object({
  nereden: slug,
  nereye: slug,
  ugrak: slug,
  genislik: z.coerce.number().pipe(z.union([z.literal(10), z.literal(25), z.literal(50)])).catch(DEFAULT_ROUTE_WIDTH),
  cadir: flag,
  karavan: flag,
  ucretsiz: flag,
})

export function parseRouteParams(sp: SP): ParsedRoute {
  // Tekrarlanan parametrede ilki; boş değer (seçilmemiş "uğrak") yok sayılır
  const one = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, (Array.isArray(v) ? v[0] : v) || undefined]))
  const p = schema.parse(one)
  const form: RouteForm = {
    from: p.nereden,
    to: p.nereye,
    via: p.ugrak,
    widthKm: p.genislik,
    tents: p.cadir ? true : undefined,
    caravans: p.karavan ? true : undefined,
    free: p.ucretsiz ? true : undefined,
  }
  if (!one.nereden && !one.nereye) return { status: "empty", form }
  if (!form.from || !form.to) return { status: "invalid", form, message: "Başlangıç ve varış illerini seç." }
  if ((one.ugrak && !form.via) || (!form.via && form.from === form.to))
    return { status: "invalid", form, message: form.via || one.ugrak ? "Uğrak ili tanıyamadık. Listeden yeniden seç." : "Başlangıç ve varış aynı il. Farklı bir il ya da bir uğrak seç." }
  if (form.via && (form.via === form.from || form.via === form.to))
    return { status: "invalid", form, message: "Uğrak ili, başlangıç ve varıştan farklı olmalı." }
  return { status: "ok", form, query: { ...form, from: form.from, to: form.to } }
}
