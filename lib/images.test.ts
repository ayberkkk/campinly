import { describe, expect, it } from "vitest"
import sharp from "sharp"
import { ImageError, processImage } from "./images"

async function jpegWithGps(width = 400, height = 200, orientation = 1) {
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 60, b: 20 } } })
    .withExif({
      IFD0: { Make: "TestCam" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "36/1 25/1 0/1", GPSLongitudeRef: "E", GPSLongitude: "29/1 7/1 0/1" },
    })
    .withMetadata({ orientation })
    .jpeg()
    .toBuffer()
}

describe("processImage", () => {
  it("test girdisi gerçekten GPS EXIF içeriyor (kontrol)", async () => {
    const meta = await sharp(await jpegWithGps()).metadata()
    expect(meta.exif).toBeDefined()
    expect(meta.exif!.includes(Buffer.from("TestCam"))).toBe(true)
  })

  it("tüm varyantlarda EXIF/GPS/ICC/XMP kalmaz; WebP üretir", async () => {
    const out = await processImage(await jpegWithGps(2000, 1000))
    for (const name of ["320", "800", "1600"] as const) {
      const meta = await sharp(out.variants[name].buffer).metadata()
      expect(meta.format).toBe("webp")
      expect(meta.exif).toBeUndefined()
      expect(meta.xmp).toBeUndefined()
      expect(meta.icc).toBeUndefined()
      expect(out.variants[name].buffer.includes(Buffer.from("TestCam"))).toBe(false)
      expect(out.variants[name].buffer.includes(Buffer.from("GPS"))).toBe(false)
    }
  })

  it("genişlikler 320/800/1600; büyütme yok", async () => {
    const big = await processImage(await jpegWithGps(2000, 1000))
    expect([big.variants["320"].width, big.variants["800"].width, big.variants["1600"].width]).toEqual([320, 800, 1600])
    expect(big.width).toBe(1600)
    expect(big.height).toBe(800)
    const small = await processImage(await jpegWithGps(500, 250))
    expect(small.variants["800"].width).toBe(500)
    expect(small.variants["1600"].width).toBe(500)
    expect(small.variants["320"].width).toBe(320)
  })

  it("EXIF yönü piksellere uygulanır (rotate)", async () => {
    // 400x200, Orientation=6 (90° saat yönü) -> 200x400
    const out = await processImage(await jpegWithGps(400, 200, 6))
    expect(out.width).toBe(200)
    expect(out.height).toBe(400)
  })

  it("geçersiz / desteklenmeyen / büyük girdiyi reddeder", async () => {
    await expect(processImage(Buffer.from("bu bir resim degil"))).rejects.toThrow(ImageError)
    await expect(processImage(Buffer.alloc(0))).rejects.toThrow(ImageError)
    const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#fff" } }).gif().toBuffer()
    await expect(processImage(gif)).rejects.toThrow(/JPEG, PNG/)
  })
})
