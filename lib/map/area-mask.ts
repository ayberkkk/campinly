import type { Feature, MultiPolygon, Polygon, Position } from "geojson"

const signedArea = (r: Position[]) =>
  r.reduce((sum, [x, y], i) => {
    const [nx, ny] = r[(i + 1) % r.length]
    return sum + x * ny - nx * y
  }, 0)

/** Alanın DIŞINI kaplayan çokgen: haritanın gezilebilen sınırlarını aşan bir çerçeve, alanın dış halkaları delik. */
export function areaMask(area: MultiPolygon): Feature<Polygon> {
  const frame: Position[] = [[-20, 10], [90, 10], [90, 65], [-20, 65], [-20, 10]]
  // Delikler çerçevenin tersi yönde olmalı (çerçeve saat yönünün tersine)
  const holes = area.coordinates.map(([ring]) => (signedArea(ring) > 0 ? [...ring].reverse() : ring))
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [frame, ...holes] } }
}
