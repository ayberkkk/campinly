import { describe, expect, it } from "vitest"

import { sliceRoute } from "./route-geometry"

// Ekvatorda 1 derece boylam ≈ 111,19 km (küresel)
const line: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 0]]
const total = 333.585

describe("sliceRoute", () => {
  it("100 km parçaları; sınırlar ardışık parçalarda ortak", () => {
    const parts = sliceRoute(line, total)
    expect(parts.map((p) => p.fromKm)).toEqual([0, 100, 200, 300])
    expect(parts[0]!.line[0]).toEqual([0, 0])
    expect(parts.at(-1)!.line.at(-1)).toEqual([3, 0])
    for (let i = 1; i < parts.length; i++) expect(parts[i]!.line[0]).toEqual(parts[i - 1]!.line.at(-1))
    expect(parts[0]!.line.at(-1)![0]).toBeCloseTo(100 / 111.195, 3)
  })

  it("tek uzun parçada birden çok sınır keser", () => {
    expect(sliceRoute([[0, 0], [3, 0]], total).map((p) => p.fromKm)).toEqual([0, 100, 200, 300])
  })

  it("dilim sayısı totalKm'den gelir (ölçekleme); artık parça açılmaz", () => {
    const parts = sliceRoute(line, 300)
    expect(parts.map((p) => p.fromKm)).toEqual([0, 100, 200])
    expect(parts.at(-1)!.line.at(-1)).toEqual([3, 0])
    expect(parts[0]!.line.at(-1)![0]).toBeCloseTo(1, 6)
  })

  it("kısa hat tek parça; boş girdi boş", () => {
    expect(sliceRoute([[0, 0], [0.5, 0]], 55.6)).toEqual([{ fromKm: 0, line: [[0, 0], [0.5, 0]] }])
    expect(sliceRoute([], 100)).toEqual([])
    expect(sliceRoute([[1, 1], [1, 1]], 10)).toEqual([])
  })
})
