/**
 * İstemci tarafında güvenle içe aktarılabilen kamp alanı tipleri.
 * Şekil, docs/STAGE-B-CONTRACT.md'deki servis sözleşmesiyle birebir aynıdır
 * (lib/services/campsites.ts server-only olduğu için istemci bileşenleri oradan içe aktaramaz).
 */
import type { FeatureCollection, Point } from "geojson"
import type { Amenity, SortKey } from "@/lib/services/campsite-filters"

export type { Amenity, SortKey }
export type CampsiteKind = "CAMP_SITE" | "CARAVAN_SITE"
export type FeeKind = "FREE" | "PAID" | "UNKNOWN"

export type CampsiteListItem = {
  id: string
  slug: string
  name: string
  kind: CampsiteKind
  lat: number
  lng: number
  province?: { name: string; slug: string } | null
  district?: { name: string; slug: string } | null
  fee: FeeKind
  amenities: Record<Amenity, boolean | null>
  tentsAllowed: boolean | null
  caravansAllowed: boolean | null
  ratingAvg: number | null
  ratingCount: number
  reviewCount: number
  stayCount: number
  distanceKm?: number
  coverPhotoUrl: string | null
}

export type CampsiteSearchResult = {
  items: CampsiteListItem[]
  total: number
  page: number
  pageSize: number
  /** `puansayilari=1` ile: en az 3/4/5 puanlı alan sayıları (minRating hariç tüm filtreler uygulanır) */
  ratingCounts?: { 3: number; 4: number; 5: number }
}

/** /api/map/points özellik özellikleri */
export type MapPointProps = {
  id: string
  slug: string
  name: string
  kind: CampsiteKind
  fee: FeeKind
  rating: number | null
  /** Kapak fotoğrafı (varsa; bc harita noktalarına eklerse) */
  cover?: string | null
}

export type Bbox = [number, number, number, number]
export type PointsFC = FeatureCollection<Point, MapPointProps>

export type ProvinceCount = { name: string; slug: string; plateCode: string | number; count: number }

export type SubRatings = { cleanliness: number | null; quiet: number | null; safety: number | null; scenery: number | null; access: number | null }

export type CampsiteReview = {
  id: string
  author: { username: string; displayName: string | null; image: string | null }
  overall: number
  body: string | null
  visitedOn: Date | string | null
  stayType: string | null
  helpfulCount: number
  createdAt: Date | string
  /** Sunucu tarafı "senin mi?" denetimi için; istemci bileşenine geçirme. */
  authorId: string
  replies: CampsiteReviewReply[]
  replyCount: number
}

export type CampsiteReviewReply = {
  id: string
  authorId: string
  author: { username: string; displayName: string | null; image: string | null }
  body: string
  createdAt: Date | string
}

export type CampsiteDetail = CampsiteListItem & {
  description: string | null
  address: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  openMonths: number[]
  capacity: number | null
  feeNote: string | null
  source: "OSM" | "OFFICIAL" | "USER"
  /** Kampın doğrulanmış işletmecisi var mı (kimlik açılmaz). */
  verifiedOwner: boolean
  osmUrl: string | null
  subRatings: SubRatings
  ratingHistogram: [number, number, number, number, number]
  /** Metni olan yorum sayısı; reviewCount yalnızca puanları da içerir. */
  writtenReviewCount: number
  recentReviews: CampsiteReview[]
  photos: Array<{ id: string; url: string; width: number; height: number; caption: string | null }>
  relatedTopics: Array<{ id: string; slug: string; title: string; postCount: number; lastPostAt: Date | string | null; categorySlug: string }>
  nearby: CampsiteListItem[]
  updatedAt: Date | string
}
