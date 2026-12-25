/** Rota sonuçlarını başlangıca uzaklığa göre dilimlere ayırır; ardışık boş dilimler tek satırda birleşir. */
export const SEGMENT_KM = 100

export function groupBySegment<T extends { alongKm: number }>(camps: T[], totalKm: number) {
  const last = Math.max(0, Math.ceil(totalKm / SEGMENT_KM) - 1)
  const buckets: T[][] = Array.from({ length: last + 1 }, () => [])
  for (const camp of camps) buckets[Math.min(last, Math.floor(camp.alongKm / SEGMENT_KM))]!.push(camp)
  const out: { fromKm: number; toKm: number; camps: T[] }[] = []
  buckets.forEach((list, i) => {
    const toKm = i === last ? Math.round(totalKm) : (i + 1) * SEGMENT_KM
    const prev = out[out.length - 1]
    if (!list.length && prev && !prev.camps.length) prev.toKm = toKm
    else out.push({ fromKm: i * SEGMENT_KM, toKm, camps: list })
  })
  return out
}
