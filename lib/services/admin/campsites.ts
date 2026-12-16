import "server-only"
import { assertCan, ForbiddenError, type AuthzUser } from "@/lib/authz"
import {
  CAMPSITE_SOURCES,
  CAMPSITE_STATUSES,
  CAMPSITE_TRISTATE_FIELDS,
  type CampsiteSourceValue,
  type CampsiteStatusValue,
} from "@/lib/admin-labels"
import { clearSlugGateCache } from "@/lib/campsite-gate"
import { prisma } from "@/lib/db"
import { lookupAdmin } from "@/lib/geo/admin"
import { assertValidLatLng, setCampsiteLocation } from "@/lib/geo/campsites"
import { Prisma } from "@/lib/generated/prisma/client"
import { campsiteTag, clearMapPointsCache, junkFlag } from "@/lib/services/campsites"
import { publicUrl } from "@/lib/storage/url"
import { campTitle, isUnnamed } from "@/lib/ui/display-name"
import type { CampsiteEditInput } from "@/lib/validation/admin"
import { writeAudit } from "./audit"
import { CampsiteUnavailableError, OutsideTurkeyError } from "./errors"
import { assertFreshCan, assertOneOf, InvalidInputError } from "./shared"

/**
 * Kamp alanı yönetimi (aşama f, dilim 2): liste, detay, düzenleme (+ otomatik alan kilidi), gizle/yayınla, kapak.
 * Yetki `campsite.edit` (moderatör+); her transaction'da aktör canlı DB durumuyla yeniden doğrulanır.
 * Slug ASLA değişmez. Kilit: değişen her alan `lockedFields`'a eklenir; OSM/resmî içe aktarma kilitli alanı ezmez.
 */

export const CAMPSITE_PAGE_SIZE = 50
type Tx = Prisma.TransactionClient

/** Herkese açık yüzeylerin önbellekleri: kapı (≤60 sn), harita noktaları (≤60 sn); kamp detayı etiketle tazelenir. */
export function clearCampsiteCaches(): void {
  clearSlugGateCache()
  clearMapPointsCache()
}

// ---------------------------------------------------------------------------
// Liste
// ---------------------------------------------------------------------------

export type AdminCampsiteRow = {
  id: string
  slug: string
  /** Sitenin görünen ad kuralıyla (çöp OSM adı → "Kaş'ta kamp alanı"). */
  displayName: string
  /** Ham ad görünen ad kuralına göre "isimsiz" mi. */
  unnamed: boolean
  province: string | null
  district: string | null
  source: CampsiteSourceValue
  status: CampsiteStatusValue
  ratingAvg: number
  ratingCount: number
  reviewCount: number
  lockedCount: number
  osmMissingSince: string | null
  createdAt: string
}

export type CampsiteListFilter = {
  q?: string
  status?: CampsiteStatusValue
  source?: CampsiteSourceValue
  /** İl slug'ı. */
  province?: string
  /** "OSM'de kayıp": osmMissingSince dolu. */
  missing?: boolean
  /** "İsimsiz": görünen ad kuralı. */
  unnamed?: boolean
  page?: number
}
export type CampsiteListPage = { items: AdminCampsiteRow[]; total: number; page: number; pageCount: number; pageSize: number }

/** LIKE joker karakterlerini kaçırır. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`)

export async function listCampsites(viewer: AuthzUser, filter: CampsiteListFilter = {}): Promise<CampsiteListPage> {
  assertCan(viewer, "campsite.edit")
  if (filter.status !== undefined) assertOneOf(filter.status, CAMPSITE_STATUSES)
  if (filter.source !== undefined) assertOneOf(filter.source, CAMPSITE_SOURCES)
  const w: Prisma.Sql[] = [Prisma.sql`TRUE`]
  const q = filter.q?.trim().slice(0, 100)
  if (q) {
    const like = `%${likeEscape(q)}%`
    w.push(Prisma.sql`(c."name" ILIKE ${like} OR c."slug" ILIKE ${like})`)
  }
  if (filter.status) w.push(Prisma.sql`c."status" = ${filter.status}::"CampsiteStatus"`)
  if (filter.source) w.push(Prisma.sql`c."source" = ${filter.source}::"CampsiteSource"`)
  if (filter.province) w.push(Prisma.sql`p."slug" = ${filter.province.slice(0, 80)}`)
  if (filter.missing) w.push(Prisma.sql`c."osmMissingSince" IS NOT NULL`)
  if (filter.unnamed) w.push(junkFlag())
  const where = Prisma.join(w, " AND ")
  const from = Prisma.sql`FROM "Campsite" c LEFT JOIN "Province" p ON p."id" = c."provinceId" LEFT JOIN "District" d ON d."id" = c."districtId"`
  const [{ n }] = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n ${from} WHERE ${where}`
  const pageCount = Math.max(Math.ceil(n / CAMPSITE_PAGE_SIZE), 1)
  const page = Math.min(Math.max(Math.trunc(filter.page ?? 1) || 1, 1), pageCount)
  const rows = await prisma.$queryRaw<
    {
      id: string
      slug: string
      name: string
      kind: "CAMP_SITE" | "CARAVAN_SITE"
      source: CampsiteSourceValue
      status: CampsiteStatusValue
      ratingAvg: number
      ratingCount: number
      reviewCount: number
      lockedCount: number
      osmMissingSince: Date | null
      createdAt: Date
      prov: string | null
      dist: string | null
    }[]
  >`SELECT c."id", c."slug", c."name", c."kind"::text AS kind, c."source"::text AS source, c."status"::text AS status, c."ratingAvg", c."ratingCount", c."reviewCount",
      COALESCE(cardinality(c."lockedFields"), 0)::int AS "lockedCount", c."osmMissingSince", c."createdAt", p."name" AS prov, d."name" AS dist
    ${from} WHERE ${where} ORDER BY c."createdAt" DESC, c."id" DESC LIMIT ${CAMPSITE_PAGE_SIZE} OFFSET ${(page - 1) * CAMPSITE_PAGE_SIZE}`
  const items = rows.map((r): AdminCampsiteRow => ({
    id: r.id,
    slug: r.slug,
    displayName: campTitle({ name: r.name, kind: r.kind, district: r.dist ? { name: r.dist } : null, province: r.prov ? { name: r.prov } : null }).title,
    unnamed: isUnnamed(r.name),
    province: r.prov,
    district: r.dist,
    source: r.source,
    status: r.status,
    ratingAvg: r.ratingAvg,
    ratingCount: r.ratingCount,
    reviewCount: r.reviewCount,
    lockedCount: r.lockedCount,
    osmMissingSince: r.osmMissingSince?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  }))
  return { items, total: n, page, pageCount, pageSize: CAMPSITE_PAGE_SIZE }
}

/** İl filtresi seçenekleri. */
export async function listProvinceOptions(viewer: AuthzUser): Promise<{ slug: string; name: string }[]> {
  assertCan(viewer, "campsite.edit")
  return (await prisma.province.findMany({ select: { slug: true, name: true }, orderBy: { plateCode: "asc" } })).map((p) => ({ slug: p.slug, name: p.name }))
}

// ---------------------------------------------------------------------------
// Detay
// ---------------------------------------------------------------------------

export type AdminCampsiteDetail = {
  id: string
  slug: string
  status: CampsiteStatusValue
  source: CampsiteSourceValue
  kind: "CAMP_SITE" | "CARAVAN_SITE"
  name: string
  displayName: string
  description: string | null
  hasWater: boolean | null
  hasElectricity: boolean | null
  hasShower: boolean | null
  hasToilet: boolean | null
  petsAllowed: boolean | null
  tentsAllowed: boolean | null
  caravansAllowed: boolean | null
  nearSea: boolean | null
  forested: boolean | null
  fee: "FREE" | "PAID" | "UNKNOWN"
  feeNote: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  capacity: number | null
  address: string | null
  lat: number | null
  lng: number | null
  province: { slug: string; name: string } | null
  district: { name: string } | null
  /** Kilitli alan adları (etiket: CAMPSITE_FIELD_LABEL). */
  lockedFields: string[]
  coverPhotoId: string | null
  ratingAvg: number
  ratingCount: number
  counts: { reviews: number; photos: number; stays: number }
  /** Kapak adayları: kampın yayındaki fotoğrafları (en çok 60). */
  photos: { id: string; thumbUrl: string; caption: string | null; source: "USER" | "OFFICIAL" | "ADMIN" }[]
  /** Kaynak paneli: yalnızca OSM kaynaklı kamplarda. `url` yalnızca bağlantıdır (döşeme/harita değil). */
  osm: { type: string; id: string; url: string; lastSeenAt: string | null; missingSince: string | null; tags: Record<string, unknown> | null } | null
  submittedBy: { id: string; username: string; displayName: string } | null
  suggestionNote: string | null
  rejectionReason: string | null
  mergedInto: { id: string; slug: string } | null
  createdAt: string
  updatedAt: string
}

export async function getCampsiteDetail(viewer: AuthzUser, id: string): Promise<AdminCampsiteDetail | null> {
  assertCan(viewer, "campsite.edit")
  const c = await prisma.campsite.findUnique({
    where: { id },
    include: {
      province: { select: { slug: true, name: true } },
      district: { select: { name: true } },
      submittedBy: { select: { id: true, username: true, displayName: true, status: true } },
      mergedInto: { select: { id: true, slug: true } },
      photos: { where: { status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, caption: true, source: true, storageKey: true, variants: true } },
      _count: { select: { reviews: { where: { status: "PUBLISHED" } }, stays: true } },
    },
  })
  if (!c) return null
  const [loc] = await prisma.$queryRaw<{ lat: number; lng: number }[]>`SELECT ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "id" = ${id} AND "location" IS NOT NULL`
  const tags = c.osmTags && typeof c.osmTags === "object" && !Array.isArray(c.osmTags) ? (c.osmTags as Record<string, unknown>) : null
  return {
    id: c.id,
    slug: c.slug,
    status: c.status,
    source: c.source,
    kind: c.kind,
    name: c.name,
    displayName: campTitle({ name: c.name, kind: c.kind, district: c.district, province: c.province }).title,
    description: c.description,
    hasWater: c.hasWater,
    hasElectricity: c.hasElectricity,
    hasShower: c.hasShower,
    hasToilet: c.hasToilet,
    petsAllowed: c.petsAllowed,
    tentsAllowed: c.tentsAllowed,
    caravansAllowed: c.caravansAllowed,
    nearSea: c.nearSea,
    forested: c.forested,
    fee: c.fee,
    feeNote: c.feeNote,
    website: c.website,
    phone: c.phone,
    openingHours: c.openingHours,
    capacity: c.capacity,
    address: c.address,
    lat: loc?.lat ?? null,
    lng: loc?.lng ?? null,
    province: c.province,
    district: c.district,
    lockedFields: c.lockedFields,
    coverPhotoId: c.coverPhotoId,
    ratingAvg: c.ratingAvg,
    ratingCount: c.ratingCount,
    counts: { reviews: c._count.reviews, photos: c.photoCount, stays: c._count.stays },
    photos: c.photos.map((p) => {
      const v = (p.variants ?? {}) as Record<string, string>
      return { id: p.id, thumbUrl: publicUrl(v["320"] ?? p.storageKey), caption: p.caption, source: p.source }
    }),
    osm: c.osmType && c.osmId !== null ? { type: c.osmType, id: c.osmId.toString(), url: `https://www.openstreetmap.org/${c.osmType}/${c.osmId}`, lastSeenAt: c.osmLastSeenAt?.toISOString() ?? null, missingSince: c.osmMissingSince?.toISOString() ?? null, tags } : null,
    submittedBy: c.submittedBy ? { id: c.submittedBy.id, username: c.submittedBy.username, displayName: c.submittedBy.status === "DELETED" ? "Silinmiş üye" : c.submittedBy.displayName } : null,
    suggestionNote: c.suggestionNote,
    rejectionReason: c.rejectionReason,
    mergedInto: c.mergedInto,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  }
}

// ---------------------------------------------------------------------------
// Düzenleme
// ---------------------------------------------------------------------------

const TEXT_FIELDS = ["name", "feeNote", "website", "phone", "openingHours"] as const
/** Denetim kaydında içeriği yazılmayan (yalnızca uzunluk) uzun metin alanları. */
const LONG_FIELDS = ["description", "address"] as const
const SCALAR_FIELDS = ["kind", "fee", "capacity", ...CAMPSITE_TRISTATE_FIELDS] as const

/** Değişiklik tespiti için iki tarafı AYNI biçime getirir: satır sonu, kenar boşlukları, web adresi (URL dönüşümü). */
function normalizeValue(field: string, v: unknown): unknown {
  if (typeof v !== "string") return v
  const t = v.replace(/\r\n?/g, "\n").trim()
  if (field === "website" && t) {
    try {
      return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).toString()
    } catch {
      return t
    }
  }
  return t === "" ? null : t
}

const short = (v: unknown): string | number | boolean | null => (v === null || v === undefined ? null : typeof v === "string" ? (v.length > 80 ? `${v.slice(0, 80)}…` : v) : (v as number | boolean))

export type UpdateCampsiteResult = { changed: string[]; tags: string[] }

export async function updateCampsite(actor: AuthzUser, input: CampsiteEditInput, opts: { ip?: string | null } = {}): Promise<UpdateCampsiteResult> {
  assertCan(actor, "campsite.edit")
  const lat = input.lat
  const lng = input.lng
  if (lat !== undefined && lng !== undefined) assertValidLatLng({ lat, lng })
  const res = await prisma.$transaction((tx) => applyCampsiteUpdate(tx, actor, input, opts))
  if (res.changed.length) clearCampsiteCaches()
  return { changed: res.changed, tags: res.changed.length ? [campsiteTag(res.slug)] : [] }
}

/**
 * Düzenlemenin işlem içi çekirdeği (yetki, satır kilidi, alan kilidi, denetim). Önbellek temizliği çağıranda, commit sonrası.
 * `opts.owner`: kampın doğrulanmış işletmecisi kendi bilgisini günceller (`campsite.edit` yerine `campsite.suggest` + kilitli satırda
 * `ownerId === actor.id` denetimi; denetim eylemi `campsite.owner_update`). Alan kilidi ve OSM davranışı aynıdır.
 */
export async function applyCampsiteUpdate(tx: Tx, actor: AuthzUser, input: CampsiteEditInput, opts: { ip?: string | null; owner?: boolean } = {}): Promise<{ changed: string[]; slug: string }> {
  const { lat, lng } = input
  await assertFreshCan(tx, actor, opts.owner ? "campsite.suggest" : "campsite.edit")
  await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${input.id} FOR UPDATE`
  const cur = await tx.campsite.findUnique({ where: { id: input.id } })
  if (!cur || cur.status === "MERGED") throw new CampsiteUnavailableError()
  if (opts.owner) {
    if (cur.ownerId !== actor.id) throw new ForbiddenError("campsite.edit")
    if (cur.status !== "PUBLISHED") throw new CampsiteUnavailableError()
  }
  const [curLoc] = await tx.$queryRaw<{ lat: number; lng: number }[]>`SELECT ST_Y("location"::geometry) AS lat, ST_X("location"::geometry) AS lng FROM "Campsite" WHERE "id" = ${input.id} AND "location" IS NOT NULL`

  const data: Record<string, unknown> = {}
  const changed: string[] = []
  const meta: Record<string, string | number | boolean | null> = {}
  const cin = input as Record<string, unknown>
  const ccur = cur as unknown as Record<string, unknown>
  for (const f of [...TEXT_FIELDS, ...SCALAR_FIELDS]) {
    if (cin[f] === undefined) continue
    const next = normalizeValue(f, cin[f])
    if (next === normalizeValue(f, ccur[f])) continue
    data[f] = next
    changed.push(f)
    meta[`old_${f}`] = short(ccur[f])
    meta[`new_${f}`] = short(next)
  }
  for (const f of LONG_FIELDS) {
    if (cin[f] === undefined) continue
    const next = normalizeValue(f, cin[f])
    if (next === normalizeValue(f, ccur[f])) continue
    data[f] = next
    changed.push(f)
    meta[`${f}Length`] = typeof next === "string" ? next.length : 0
  }
  if (data.name === null) throw new CampsiteUnavailableError()

  let moved = false
  let admin: Awaited<ReturnType<typeof lookupAdmin>> extends Map<string, infer V> ? V | undefined : never
  if (lat !== undefined && lng !== undefined && (!curLoc || Math.abs(curLoc.lat - lat) > 1e-6 || Math.abs(curLoc.lng - lng) > 1e-6)) {
    moved = true
    changed.push("location")
    meta.old_location = curLoc ? `${curLoc.lat.toFixed(5)},${curLoc.lng.toFixed(5)}` : null
    meta.new_location = `${lat.toFixed(5)},${lng.toFixed(5)}`
    // Konum değişince il/ilçe mevcut sınır sorgusuyla yeniden atanır.
    admin = (await lookupAdmin(tx, [{ key: "k", lat, lng }])).get("k")
    if (!admin?.provinceId) throw new OutsideTurkeyError()
    data.provinceId = admin.provinceId
    data.districtId = admin.districtId ?? null
  }
  if (changed.length === 0) return { changed: [] as string[], slug: cur.slug }

  const lockedFields = [...new Set([...cur.lockedFields, ...changed])]
  await tx.campsite.update({ where: { id: cur.id }, data: { ...data, lockedFields } as Prisma.CampsiteUncheckedUpdateInput })
  if (moved) await setCampsiteLocation(cur.id, { lat: lat!, lng: lng! }, tx)
  await writeAudit(tx, { actorId: actor.id, action: opts.owner ? "campsite.owner_update" : "campsite.edit", targetType: "CAMPSITE", targetId: cur.id, metadata: { fields: changed.join(","), ...meta }, ip: opts.ip })
  return { changed, slug: cur.slug }
}

/** Alanın kilidini açar: OSM bir sonraki içe aktarmada günceller. */
export async function unlockCampsiteField(actor: AuthzUser, input: { id: string; field: string; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "campsite.edit")
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.edit")
    await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${input.id} FOR UPDATE`
    const c = await tx.campsite.findUnique({ where: { id: input.id }, select: { slug: true, lockedFields: true } })
    if (!c) throw new CampsiteUnavailableError()
    if (!c.lockedFields.includes(input.field)) throw new InvalidInputError()
    await tx.campsite.update({ where: { id: input.id }, data: { lockedFields: c.lockedFields.filter((f) => f !== input.field) } })
    await writeAudit(tx, { actorId: actor.id, action: "campsite.unlock", targetType: "CAMPSITE", targetId: input.id, metadata: { field: input.field }, ip: input.ip })
    return c.slug
  })
  return { tags: [campsiteTag(slug)] }
}

// ---------------------------------------------------------------------------
// Gizle / yayınla
// ---------------------------------------------------------------------------

async function applyStatus(tx: Tx, actor: AuthzUser, id: string, to: "PUBLISHED" | "HIDDEN", ip?: string | null): Promise<string | null> {
  await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${id} FOR UPDATE`
  const c = await tx.campsite.findUnique({ where: { id }, select: { slug: true, status: true } })
  if (!c) throw new CampsiteUnavailableError()
  // Gizle: yalnızca yayındakini. Yayınla: yalnızca gizliyi (PENDING öneri kuyruğundan, MERGED/REJECTED geri açılmaz).
  if (c.status !== (to === "HIDDEN" ? "PUBLISHED" : "HIDDEN")) return null
  await tx.campsite.update({ where: { id }, data: { status: to } })
  await writeAudit(tx, { actorId: actor.id, action: to === "HIDDEN" ? "campsite.hide" : "campsite.publish", targetType: "CAMPSITE", targetId: id, ip })
  return c.slug
}

export async function setCampsiteStatus(actor: AuthzUser, input: { id: string; status: "PUBLISHED" | "HIDDEN"; ip?: string | null }): Promise<{ changed: boolean; tags: string[] }> {
  assertCan(actor, "campsite.edit")
  assertOneOf(input.status, ["PUBLISHED", "HIDDEN"] as const)
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.edit")
    return applyStatus(tx, actor, input.id, input.status, input.ip)
  })
  if (!slug) return { changed: false, tags: [] }
  clearCampsiteCaches()
  return { changed: true, tags: [campsiteTag(slug)] }
}

/** "OSM'de kayıp" kamplarını toplu gizler (yalnızca yayındaki ve osmMissingSince dolu olanlar; en çok 50). */
export async function bulkHideMissing(actor: AuthzUser, ids: string[], opts: { ip?: string | null } = {}): Promise<{ done: string[]; skipped: string[]; tags: string[] }> {
  assertCan(actor, "campsite.edit")
  const done: string[] = []
  const skipped: string[] = []
  const tags: string[] = []
  for (const id of [...new Set(ids)].slice(0, 50)) {
    const slug = await prisma.$transaction(async (tx) => {
      await assertFreshCan(tx, actor, "campsite.edit")
      const c = await tx.campsite.findUnique({ where: { id }, select: { osmMissingSince: true } })
      if (!c || c.osmMissingSince === null) return null
      return applyStatus(tx, actor, id, "HIDDEN", opts.ip)
    })
    if (slug) {
      done.push(id)
      tags.push(campsiteTag(slug))
    } else skipped.push(id)
  }
  if (done.length) clearCampsiteCaches()
  return { done, skipped, tags }
}

// ---------------------------------------------------------------------------
// Kapak
// ---------------------------------------------------------------------------

/**
 * Kapak: kampın kendi YAYINDAKİ fotoğraflarından biri (`photoId`) ya da otomatik (`null`: en yeni üye fotoğrafı).
 * Elle seçim `coverPhotoId` alanını kilitler (resmî içe aktarma ezmez); otomatik kilidi kaldırır.
 */
export async function setCampsiteCover(actor: AuthzUser, input: { id: string; photoId: string | null; ip?: string | null }): Promise<{ tags: string[] }> {
  assertCan(actor, "campsite.edit")
  const slug = await prisma.$transaction(async (tx) => {
    await assertFreshCan(tx, actor, "campsite.edit")
    await tx.$queryRaw`SELECT "id" FROM "Campsite" WHERE "id" = ${input.id} FOR UPDATE`
    const c = await tx.campsite.findUnique({ where: { id: input.id }, select: { slug: true, status: true, lockedFields: true, coverPhotoId: true } })
    if (!c || c.status === "MERGED") throw new CampsiteUnavailableError()
    if (input.photoId) {
      const p = await tx.photo.findFirst({ where: { id: input.photoId, campsiteId: input.id, status: "PUBLISHED" }, select: { id: true } })
      if (!p) throw new InvalidInputError()
    }
    const locked = new Set(c.lockedFields)
    if (input.photoId) locked.add("coverPhotoId")
    else locked.delete("coverPhotoId")
    await tx.campsite.update({ where: { id: input.id }, data: { coverPhotoId: input.photoId, lockedFields: [...locked] } })
    await writeAudit(tx, { actorId: actor.id, action: "campsite.cover", targetType: "CAMPSITE", targetId: input.id, metadata: { fromPhoto: c.coverPhotoId, toPhoto: input.photoId }, ip: input.ip })
    return c.slug
  })
  clearCampsiteCaches()
  return { tags: [campsiteTag(slug)] }
}
