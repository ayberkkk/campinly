import { describe, expect, it } from "vitest"
import { ALL_MONTHS, currentMonthInIstanbul, deriveOpenMonths, formatOpenMonths } from "./open-months"

const hours = (openingHours: string) => deriveOpenMonths({ openingHours }).months
const note = (description: string) => deriveOpenMonths({ description }).months
const all = [...ALL_MONTHS]
const aprOct = [4, 5, 6, 7, 8, 9, 10]

describe("deriveOpenMonths: openingHours", () => {
  it.each(["24/7", "7/24 açık", "Yıl boyu açık", "12 ay açık", "Mo-Su 09:00-22:00", "Mo-Sa 08:00-18:00", "Mo-Su 08:00-11:00, 17:30-23:00"])("%s → 12 ay", (v) => {
    expect(hours(v)).toEqual(all)
  })
  it("kapalı ay listesi tümleyene döner", () => {
    expect(hours("Aralık, ocak ve şubatta kapalı")).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
  it("Türkçe ve OSM aralıkları", () => {
    expect(hours("Nisan-Ekim arası")).toEqual(aprOct)
    expect(hours("1 Nisan – 31 Ekim")).toEqual(aprOct)
    expect(hours("Apr-Oct")).toEqual(aprOct)
    expect(hours("Kasım–Mart arası kapalı")).toEqual(aprOct)
    expect(hours("Kasım-Mart")).toEqual([1, 2, 3, 11, 12])
  })
  it.each(["Yazın açık", "Kışın kapalı", "sezonluk", "PH off", ""])("%s → tahmin yok", (v) => {
    expect(hours(v)).toBeNull()
  })
  it("okunamayan saat bilgisi varken açıklamaya güvenilmez", () => {
    expect(deriveOpenMonths({ openingHours: "Yazın açık", description: "• Yıl boyu açık." }).months).toBeNull()
  })
})

describe("deriveOpenMonths: açıklama", () => {
  it.each([
    ["• Listeye göre mayıs–ekim arası açık; parsellerde elektrik var.", [5, 6, 7, 8, 9, 10]],
    ["• Sezon 15 Nisan–15 Kasım arası; kışın kapalı.", [4, 5, 6, 7, 8, 9, 10, 11]],
    ["• Nisan–Ekim arası açık, kışın kapalı.", aprOct],
    ["• 1 Nisan–15 Aralık arası açık; kış ortasında gitmeyi planlama.", [4, 5, 6, 7, 8, 9, 10, 11, 12]],
    ["• Sezon 1 Mayıs–1 Kasım arası olarak belirtiliyor.", [5, 6, 7, 8, 9, 10]],
    ["• Sezon mayıs ortasından eylül ortasına kadar sürüyor; kış aylarında açık değil.", [5, 6, 7, 8, 9]],
    ["• Kamp listelerinde sezon Nisan–Ekim arası olarak geçiyor.", aprOct],
    ["• Park yıl boyu açık ve kış kampına da uygun olduğunu belirtiyor.", all],
    ["• Yaklaşık 19 dönümlük yeşil bir arazi üzerinde ve 12 ay açık.", all],
    ["• Yıl boyunca açık olarak listeleniyor.", all],
    ["• Yıl boyu açık; ana tırmanış sezonu sonbahardan ilkbahara kadar.", all],
  ])("%s", (text, months) => {
    expect(note(text)).toEqual(months)
  })

  it.each([
    "• Tırmanış sezonu eylül ortasından mayıs sonuna kadar; yazın hava sıcak.",
    "• Ortak havuz sezonluk, 1 Mayıs–15 Ekim arası açık.",
    "• En kalabalık dönem haziran sonu ile temmuz ortası (lavanta sezonu).",
    "• Sezonluk çalışıyor; açılış 1 Nisan, kapanış ekim-kasım arasında, gitmeden açık olduğunu teyit et.",
    "• Yalnızca yaz sezonunda açık olarak listeleniyor.",
    "• 2025'te kapalı bulunmuş, temmuz-ağustos dışında alan sakin.",
    "• Ağustosta açık olduğu görüldü.",
    "• Eylülde kapalı bulunmuş.",
    "• Kışın da açık; kar motoru sunuluyor.",
    "• Aladağlar'da yürüyüş için en uygun aylar haziran, temmuz ve ağustos.",
    "Bu notları Aralık 2026'da herkese açık kaynaklardan derledik (a.com).",
  ])("tahmin yok: %s", (text) => {
    expect(note(text)).toBeNull()
  })

  it("belirsizlik notu her şeyi iptal eder", () => {
    expect(note("• Yıl boyu açık.\n• Listede alan geçici olarak kapalı görünüyor.")).toBeNull()
    expect(deriveOpenMonths({ openingHours: "24/7", description: "• Eylül 2026'da kapı kilitli bulundu." }).months).toBeNull()
  })
  it("çelişki sonuç üretmez", () => {
    for (const input of [
      { openingHours: "24/7", description: "• Mayıs–Ekim arası açık." },
      { description: "• Yıl boyu açık.\n• Kışın kar nedeniyle kapalı olabiliyor." },
      { openingHours: "Mo-Su 09:00-22:00", description: "• Kışın kapalı." },
      { description: "• Nisan–Ekim arası açık.\n• Sezon 1 Mayıs–31 Ekim arası." },
    ])
      expect(deriveOpenMonths(input)).toMatchObject({ months: null, conflict: true })
  })
  it("günlük saat varken açıklamadaki sezon geçerli", () => {
    expect(deriveOpenMonths({ openingHours: "Mo-Su 09:00-22:00", description: "• Nisan–Ekim arası açık." }).months).toEqual(aprOct)
  })
  it("market kapalı olması kampı etkilemez", () => {
    expect(deriveOpenMonths({ openingHours: "24/7", description: "• Sezon dışında tesisteki market kapalı olabiliyor." }).months).toEqual(all)
  })
})

describe("formatOpenMonths", () => {
  it("biçimler", () => {
    expect(formatOpenMonths([])).toBeNull()
    expect(formatOpenMonths(all)).toBe("Yıl boyu açık")
    expect(formatOpenMonths(aprOct)).toBe("Nisan–Ekim")
    expect(formatOpenMonths([1, 2, 11, 12])).toBe("Kasım–Şubat")
    expect(formatOpenMonths([1, 4, 5])).toBe("Ocak, Nisan–Mayıs")
  })
})

describe("currentMonthInIstanbul", () => {
  it("ay sınırı Türkiye saatine göre", () => {
    expect(currentMonthInIstanbul(new Date("2026-12-31T20:59:00Z"))).toBe(12)
    expect(currentMonthInIstanbul(new Date("2026-12-31T21:00:00Z"))).toBe(1)
  })
})
