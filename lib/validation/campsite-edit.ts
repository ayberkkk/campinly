import { z } from "zod"

import { FEES, FEE_NOTE_MAX, HOURS_MAX, NAME_MAX, NAME_MIN, NOTE_MAX, phoneField, triState, websiteField } from "./suggest"

/**
 * Üyenin yayındaki bir kampın bilgisini tamamlaması / düzeltmesi (saf). Boş ya da "bilinmiyor" = "bu alan için bir şey
 * söylemiyorum"; üye bilgi SİLEMEZ, silinmesi gerekeni nota yazar. Konum ve açıklama bilerek dışarıda.
 */
export const EDIT_AMENITY_FIELDS = ["hasWater", "hasElectricity", "hasShower", "hasToilet", "petsAllowed", "tentsAllowed", "caravansAllowed"] as const
export const EDIT_FIELDS = [...EDIT_AMENITY_FIELDS, "fee", "feeNote", "name", "phone", "website", "openingHours"] as const
export type EditField = (typeof EDIT_FIELDS)[number]
export type EditChanges = Partial<Record<EditField, string | boolean>>

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} en çok ${max} karakter olabilir.`)
    .transform((v) => v || null)

export const campsiteEditProposalSchema = z.object({
  hasWater: triState,
  hasElectricity: triState,
  hasShower: triState,
  hasToilet: triState,
  petsAllowed: triState,
  tentsAllowed: triState,
  caravansAllowed: triState,
  fee: z.enum(FEES, { error: "Ücret bilgisini seç." }).transform((v) => (v === "UNKNOWN" ? null : v)),
  feeNote: text(FEE_NOTE_MAX, "Ücret notu"),
  name: text(NAME_MAX, "Ad").refine((v) => v === null || v.length >= NAME_MIN, `Ad en az ${NAME_MIN} karakter olmalı.`),
  phone: phoneField,
  website: websiteField,
  openingHours: text(HOURS_MAX, "Açık olduğu zamanlar"),
  note: text(NOTE_MAX, "Not"),
})
export type CampsiteEditProposal = z.infer<typeof campsiteEditProposalSchema>

/** Yalnızca dolu VE mevcut değerden farklı alanlar. */
export function editDiff(proposal: CampsiteEditProposal, current: Record<EditField, unknown>): EditChanges {
  const out: EditChanges = {}
  for (const f of EDIT_FIELDS) {
    const v = proposal[f]
    if (v === null) continue
    let cur = current[f]
    if (typeof cur === "string") cur = f === "website" ? (websiteField.safeParse(cur).data ?? cur) : cur.trim()
    if (v !== cur) out[f] = v
  }
  return out
}

/** Kayıttaki JSON'dan yalnızca bilinen alanları okur. */
export function readChanges(json: unknown): EditChanges {
  const out: EditChanges = {}
  if (!json || typeof json !== "object" || Array.isArray(json)) return out
  for (const f of EDIT_FIELDS) {
    const v = (json as Record<string, unknown>)[f]
    if (typeof v === "string" || typeof v === "boolean") out[f] = v
  }
  return out
}
