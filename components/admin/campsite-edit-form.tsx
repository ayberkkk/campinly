"use client"

import { ActionForm } from "@/components/admin/action-form"
import { TextField, fieldErrorsOf } from "@/components/auth/form-parts"
import { AmenityGrid, FEE_OPTIONS, KIND_OPTIONS, LockBadge, SelectField, TextAreaField } from "@/components/suggest/fields"
import { LocationPicker } from "@/components/suggest/location-picker"
import { updateCampsiteAction } from "@/lib/actions/admin"
import { CAMPSITE_TRISTATE_FIELDS } from "@/lib/admin-labels"
import { DESCRIPTION_MAX, FEE_NOTE_MAX, NAME_MAX, NAME_MIN } from "@/lib/validation/suggest"

/** Düzenleme formunun ihtiyaç duyduğu alanlar (istemciye yalnızca bunlar gider). */
export type CampsiteEditValues = {
  id: string
  name: string
  kind: string
  description: string | null
  fee: string
  feeNote: string | null
  website: string | null
  phone: string | null
  openingHours: string | null
  capacity: number | null
  address: string | null
  lat: number | null
  lng: number | null
  lockedFields: string[]
} & Record<(typeof CAMPSITE_TRISTATE_FIELDS)[number], boolean | null>

/** Kamp düzenleme formu. Hatalı kayıtta gönderilen değerler korunur. Kilitli alanlar işaretli; kaydedilen her değişen alan kilitlenir. Slug değişmez. */
export function CampsiteEditForm({ c }: { c: CampsiteEditValues }) {
  const locked = c.lockedFields
  const is = (f: string) => locked.includes(f)
  const lab = (text: string, f: string) => (is(f) ? <>{text} <LockBadge /></> : text)
  return (
    <ActionForm action={updateCampsiteAction} fields={{ id: c.id }} submitLabel="Değişiklikleri kaydet" className="gap-6">
      {(state) => {
        const err = (k: string) => fieldErrorsOf(state, k)
        const v = (k: string, fallback: string | null | undefined) => state.values?.[k] ?? fallback ?? ""
        const tri = Object.fromEntries(
          CAMPSITE_TRISTATE_FIELDS.map((f) => {
            const sv = state.values?.[f]
            return [f, sv === undefined ? c[f] : sv === "true" ? true : sv === "false" ? false : null]
          }),
        )
        return (
          <>
            <TextField label={lab("Ad", "name")} name="name" defaultValue={v("name", c.name)} minLength={NAME_MIN} maxLength={NAME_MAX} required errors={err("name")} hint="Sitede görünen ad bundan türetilir; slug (adres) hiçbir zaman değişmez." />
            <SelectField name="kind" label="Tür" defaultValue={v("kind", c.kind)} options={KIND_OPTIONS} errors={err("kind")} locked={is("kind")} />
            <TextAreaField name="description" label="Açıklama" optional maxLength={DESCRIPTION_MAX} rows={5} defaultValue={v("description", c.description)} errors={err("description")} locked={is("description")} />

            <fieldset className="flex flex-col gap-3">
              <legend className="mb-1 font-display text-lg font-semibold">Olanaklar</legend>
              <AmenityGrid values={tri} locked={locked} />
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField name="fee" label="Ücret" defaultValue={v("fee", c.fee)} options={FEE_OPTIONS} errors={err("fee")} locked={is("fee")} />
              <TextField label={lab("Ücret notu", "feeNote")} name="feeNote" defaultValue={v("feeNote", c.feeNote)} maxLength={FEE_NOTE_MAX} optional errors={err("feeNote")} />
              <TextField label={lab("Web sitesi", "website")} name="website" inputMode="url" defaultValue={v("website", c.website)} optional errors={err("website")} autoComplete="off" hint="https:// yazmasan da olur." />
              <TextField label={lab("Telefon", "phone")} name="phone" type="tel" defaultValue={v("phone", c.phone)} optional errors={err("phone")} autoComplete="off" />
              <TextField label={lab("Açılış saatleri", "openingHours")} name="openingHours" defaultValue={v("openingHours", c.openingHours)} optional errors={err("openingHours")} />
              <TextField label={lab("Kapasite", "capacity")} name="capacity" inputMode="numeric" defaultValue={v("capacity", c.capacity != null ? String(c.capacity) : "")} optional errors={err("capacity")} />
            </div>
            <TextField label={lab("Adres", "address")} name="address" defaultValue={v("address", c.address)} optional errors={err("address")} />

            <div className="flex flex-col gap-2">
              <h3 className="flex flex-wrap items-center gap-x-2 font-display text-lg font-semibold">
                Konum {is("location") ? <LockBadge /> : null}
              </h3>
              <p className="text-sm text-muted-foreground">Konum değişirse il ve ilçe yeni konuma göre yeniden atanır.</p>
              <LocationPicker
                defaultLat={state.values?.lat ? Number(state.values.lat.replace(",", ".")) || c.lat : c.lat}
                defaultLng={state.values?.lng ? Number(state.values.lng.replace(",", ".")) || c.lng : c.lng}
                latErrors={err("lat")}
                lngErrors={err("lng")}
              />
            </div>
          </>
        )
      }}
    </ActionForm>
  )
}
