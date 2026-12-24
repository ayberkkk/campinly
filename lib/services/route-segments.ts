/** Rota sonuçlarını başlangıca uzaklığa göre dilimlere ayırır (yalnızca dolu dilimler döner). */
export const SEGMENT_KM = 100

export function groupBySegment<T extends { alongKm: number }>(camps: T[], totalKm: number) {
  const last = Math.max(0, Math.ceil(totalKm / SEGMENT_KM) - 1)
  const out: { fromKm: number; toKm: number; camps: T[] }[] = []
  for (const camp of camps) {
    const i = Math.min(last, Math.floor(camp.alongKm / SEGMENT_KM))
    const fromKm = i * SEGMENT_KM
    let seg = out[out.length - 1]
    if (!seg || seg.fromKm !== fromKm) out.push((seg = { fromKm, toKm: i === last ? Math.round(totalKm) : fromKm + SEGMENT_KM, camps: [] }))
    seg.camps.push(camp)
  }
  return out
}
