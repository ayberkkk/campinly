import { describe, expect, it } from "vitest"
import { mapOsmTags, parseYesNo, skipReason, UNNAMED_CAMPSITE } from "./tags"

describe("parseYesNo", () => {
  it("yes/no ve varyantları", () => {
    expect(parseYesNo("yes")).toBe(true)
    expect(parseYesNo(" Yes ")).toBe(true)
    expect(parseYesNo("designated")).toBe(true)
    expect(parseYesNo("no")).toBe(false)
    expect(parseYesNo("NO")).toBe(false)
    expect(parseYesNo("maybe")).toBeNull()
    expect(parseYesNo("")).toBeNull()
    expect(parseYesNo(undefined)).toBeNull()
  })
  it("ek doğru değerler", () => {
    expect(parseYesNo("hot", ["hot"])).toBe(true)
    expect(parseYesNo("hot")).toBeNull()
  })
})

describe("mapOsmTags: ad", () => {
  it("name:tr, name'e üstün gelir", () => {
    expect(mapOsmTags({ tourism: "camp_site", name: "Olympos Camp", "name:tr": "Olimpos Kamp" }).name).toBe("Olimpos Kamp")
  })
  it("name yoksa 'İsimsiz kamp alanı'", () => {
    expect(mapOsmTags({ tourism: "camp_site" }).name).toBe(UNNAMED_CAMPSITE)
    expect(mapOsmTags({ tourism: "camp_site", name: "   " }).name).toBe(UNNAMED_CAMPSITE)
  })
  it("boşlukları sadeleştirir ve Türkçe karakteri korur", () => {
    expect(mapOsmTags({ tourism: "camp_site", name: "  Çıralı   İğneada  " }).name).toBe("Çıralı İğneada")
  })
})

describe("mapOsmTags: ücret", () => {
  it("fee=yes -> PAID, fee=no -> FREE", () => {
    expect(mapOsmTags({ tourism: "camp_site", fee: "yes" }).fee).toBe("PAID")
    expect(mapOsmTags({ tourism: "camp_site", fee: "no" }).fee).toBe("FREE")
  })
  it("etiket yoksa UNKNOWN", () => {
    expect(mapOsmTags({ tourism: "camp_site" })).toMatchObject({ fee: "UNKNOWN", feeNote: null })
  })
  it("fee=donation -> FREE + bağış notu", () => {
    expect(mapOsmTags({ tourism: "camp_site", fee: "donation" })).toMatchObject({ fee: "FREE", feeNote: "Bağışa dayalı" })
  })
  it("charge varsa PAID + feeNote (fee etiketi olmasa da)", () => {
    expect(mapOsmTags({ tourism: "camp_site", charge: "150 TRY/kişi" })).toMatchObject({ fee: "PAID", feeNote: "150 TRY/kişi" })
    expect(mapOsmTags({ tourism: "camp_site", fee: "yes", charge: "20 EUR" })).toMatchObject({ fee: "PAID", feeNote: "20 EUR" })
  })
  it("fee=no açıkça belirtilmişse charge onu ezmez", () => {
    expect(mapOsmTags({ tourism: "camp_site", fee: "no", charge: "0" })).toMatchObject({ fee: "FREE", feeNote: null })
  })
})

describe("mapOsmTags: olanaklar", () => {
  it("drinking_water / water_point", () => {
    expect(mapOsmTags({ tourism: "camp_site", drinking_water: "yes" }).hasWater).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", drinking_water: "no" }).hasWater).toBe(false)
    expect(mapOsmTags({ tourism: "camp_site", water_point: "yes" }).hasWater).toBe(true)
    // biri true ise true (içme suyu yok ama su noktası var)
    expect(mapOsmTags({ tourism: "camp_site", drinking_water: "no", water_point: "yes" }).hasWater).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site" }).hasWater).toBeNull()
  })
  it("power_supply", () => {
    expect(mapOsmTags({ tourism: "caravan_site", power_supply: "yes" }).hasElectricity).toBe(true)
    expect(mapOsmTags({ tourism: "caravan_site", power_supply: "no" }).hasElectricity).toBe(false)
    expect(mapOsmTags({ tourism: "caravan_site", power_supply: "CEE" }).hasElectricity).toBeNull()
  })
  it("shower=yes/hot/cold -> true, no -> false", () => {
    for (const v of ["yes", "hot", "cold", "hot;cold"]) expect(mapOsmTags({ tourism: "camp_site", shower: v }).hasShower).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", shower: "no" }).hasShower).toBe(false)
    expect(mapOsmTags({ tourism: "camp_site" }).hasShower).toBeNull()
  })
  it("toilets", () => {
    expect(mapOsmTags({ tourism: "camp_site", toilets: "yes" }).hasToilet).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", toilets: "flush" }).hasToilet).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", toilets: "no" }).hasToilet).toBe(false)
  })
  it("dog=leashed/yes -> true, no -> false; pets", () => {
    expect(mapOsmTags({ tourism: "camp_site", dog: "leashed" }).petsAllowed).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", dog: "yes" }).petsAllowed).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", dog: "no" }).petsAllowed).toBe(false)
    expect(mapOsmTags({ tourism: "camp_site", pets: "yes" }).petsAllowed).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", pets: "no" }).petsAllowed).toBe(false)
    expect(mapOsmTags({ tourism: "camp_site", dog: "no", pets: "yes" }).petsAllowed).toBe(true)
  })
})

describe("mapOsmTags: çadır / karavan / tür", () => {
  it("camp_site: etiket yoksa çadır ve karavan bilinmiyor (null)", () => {
    expect(mapOsmTags({ tourism: "camp_site" })).toMatchObject({ kind: "CAMP_SITE", tentsAllowed: null, caravansAllowed: null })
  })
  it("caravan_site: karavan varsayılan true (PLAN §3), çadır bilinmiyor", () => {
    expect(mapOsmTags({ tourism: "caravan_site" })).toMatchObject({ kind: "CARAVAN_SITE", tentsAllowed: null, caravansAllowed: true })
  })
  it("açık etiketler varsayılanı ezer", () => {
    expect(mapOsmTags({ tourism: "camp_site", tents: "no", caravans: "yes" })).toMatchObject({ tentsAllowed: false, caravansAllowed: true })
    expect(mapOsmTags({ tourism: "caravan_site", caravans: "no", tents: "yes" })).toMatchObject({ tentsAllowed: true, caravansAllowed: false })
  })
  it("motorhome karavan izni sayılır", () => {
    expect(mapOsmTags({ tourism: "camp_site", motorhome: "yes" }).caravansAllowed).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", caravans: "no", motorhome: "yes" }).caravansAllowed).toBe(true)
    expect(mapOsmTags({ tourism: "camp_site", motorhome: "no" }).caravansAllowed).toBe(false)
  })
})

describe("mapOsmTags: iletişim", () => {
  it("website önceliği ve normalizasyon", () => {
    expect(mapOsmTags({ tourism: "camp_site", website: "https://example.com/kamp" }).website).toBe("https://example.com/kamp")
    expect(mapOsmTags({ tourism: "camp_site", "contact:website": "www.kamp.com.tr" }).website).toBe("https://www.kamp.com.tr/")
    expect(mapOsmTags({ tourism: "camp_site", url: "http://old.example.org" }).website).toBe("http://old.example.org/")
    expect(mapOsmTags({ tourism: "camp_site", website: "https://a.com", "contact:website": "https://b.com" }).website).toBe("https://a.com/")
  })
  it("güvensiz / bozuk website reddedilir", () => {
    expect(mapOsmTags({ tourism: "camp_site", website: "javascript:alert(1)" }).website).toBeNull()
    expect(mapOsmTags({ tourism: "camp_site", website: "ftp://x.com" }).website).toBeNull()
    expect(mapOsmTags({ tourism: "camp_site", website: "yok" }).website).toBeNull()
    expect(mapOsmTags({ tourism: "camp_site", website: "iki kelime" }).website).toBeNull()
    expect(mapOsmTags({ tourism: "camp_site", website: "https://user:pw@example.com" }).website).toBeNull()
    expect(mapOsmTags({ tourism: "camp_site", website: "user@example.com" }).website).toBeNull()
  })
  it("phone / contact:phone, çoklu numarada ilki", () => {
    expect(mapOsmTags({ tourism: "camp_site", phone: "+90 242 000 00 00" }).phone).toBe("+90 242 000 00 00")
    expect(mapOsmTags({ tourism: "camp_site", "contact:phone": "+902420000000" }).phone).toBe("+902420000000")
    expect(mapOsmTags({ tourism: "camp_site", phone: "+90 242 111 11 11; +90 532 222 22 22" }).phone).toBe("+90 242 111 11 11")
    expect(mapOsmTags({ tourism: "camp_site", phone: "bilinmiyor" }).phone).toBeNull()
  })
})

describe("mapOsmTags: diğer", () => {
  it("opening_hours, capacity, description (tr öncelikli)", () => {
    const m = mapOsmTags({ tourism: "camp_site", opening_hours: "Apr-Oct", capacity: "120", description: "EN", "description:tr": "Sakin bir yer" })
    expect(m).toMatchObject({ openingHours: "Apr-Oct", capacity: 120, description: "Sakin bir yer" })
  })
  it("capacity: sayı olmayan/aralık/sıfır -> null", () => {
    for (const c of ["50-100", "çok", "0", "-5", "1e3"]) expect(mapOsmTags({ tourism: "camp_site", capacity: c }).capacity).toBeNull()
  })
  it("adres etiketlerinden adres", () => {
    expect(mapOsmTags({ tourism: "camp_site", "addr:street": "Sahil Yolu", "addr:housenumber": "5", "addr:city": "Muğla" }).address).toBe("Sahil Yolu 5, Muğla")
    expect(mapOsmTags({ tourism: "camp_site", "addr:full": "Tam adres" }).address).toBe("Tam adres")
    expect(mapOsmTags({ tourism: "camp_site" }).address).toBeNull()
  })
  it("gerçekçi etiket seti", () => {
    const m = mapOsmTags({
      tourism: "camp_site", name: "Kabak Koyu Camping", "name:tr": "Kabak Koyu Kamp", fee: "yes", charge: "400 TRY", dog: "leashed",
      shower: "hot", drinking_water: "yes", power_supply: "yes", toilets: "yes", tents: "yes", caravans: "no",
      "contact:phone": "+90 252 000 00 00", "contact:website": "kabak.example.com", capacity: "80",
    })
    expect(m).toMatchObject({
      name: "Kabak Koyu Kamp", kind: "CAMP_SITE", fee: "PAID", feeNote: "400 TRY", petsAllowed: true, hasShower: true, hasWater: true,
      hasElectricity: true, hasToilet: true, tentsAllowed: true, caravansAllowed: false, capacity: 80,
      phone: "+90 252 000 00 00", website: "https://kabak.example.com/",
    })
  })
})

describe("skipReason", () => {
  it("özel/kapalı erişim", () => {
    expect(skipReason({ tourism: "camp_site", access: "private" })).toBe("access=private")
    expect(skipReason({ tourism: "camp_site", access: "no" })).toBe("access=no")
    expect(skipReason({ tourism: "camp_site", access: "customers" })).toBeNull()
    expect(skipReason({ tourism: "camp_site", access: "yes" })).toBeNull()
  })
  it("group_only", () => {
    expect(skipReason({ tourism: "camp_site", group_only: "yes" })).toBe("group_only=yes")
    expect(skipReason({ tourism: "camp_site", group_only: "no" })).toBeNull()
  })
  it("disused:/abandoned: önekleri", () => {
    expect(skipReason({ "disused:tourism": "camp_site" })).toBe("disused:tourism")
    expect(skipReason({ tourism: "camp_site", "abandoned:name": "x" })).toBe("abandoned:name")
    expect(skipReason({ tourism: "camp_site", disused: "yes" })).toBe("disused=yes")
  })
  it("normal kayıt elenmez", () => {
    expect(skipReason({ tourism: "camp_site", name: "X" })).toBeNull()
  })
})
