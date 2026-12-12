"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"
import { CircleCheck, MapPinned, TriangleAlert } from "lucide-react"

import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { AmenityGrid, FEE_OPTIONS, KIND_OPTIONS, SelectField, TextAreaField } from "@/components/suggest/fields"
import { LocationPicker } from "@/components/suggest/location-picker"
import { suggestCampsiteAction } from "@/lib/actions/suggest"
import { initialActionState } from "@/lib/actions/types"
import { CAMPSITE_TRISTATE_FIELDS } from "@/lib/admin-labels"
import { DESCRIPTION_MAX, FEE_NOTE_MAX, NAME_MAX, NAME_MIN, NOTE_MAX } from "@/lib/validation/suggest"

type Nearby = { slug: string; displayName: string; distanceM: number }

/** Konum değişince 300 m içindeki yayındaki kampları getirir (engellemez, yalnızca uyarır). Hata: `failed`. */
function useNearby(lat: number | null, lng: number | null) {
  const [result, setResult] = useState<{ key: string; items: Nearby[]; failed: boolean } | null>(null)
  const key = lat !== null && lng !== null ? `${lat.toFixed(5)},${lng.toFixed(5)}` : null
  useEffect(() => {
    if (!key) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      const [la, lo] = key.split(",")
      fetch(`/api/campsites/yakindaki?lat=${la}&lng=${lo}`, { signal: ctl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("http"))))
        .then((j: { items?: Nearby[] }) => setResult({ key, items: j.items ?? [], failed: false }))
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) setResult({ key, items: [], failed: true })
        })
    }, 500)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [key])
  const cur = result && result.key === key ? result : null
  return { items: cur?.items ?? [], failed: cur?.failed ?? false }
}

function SuccessPanel({ message }: { message: string }) {
  return (
    <div role="status" className="rounded-2xl border border-primary/30 bg-primary/5 p-6 text-center sm:p-8">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-primary text-primary-foreground">
        <CircleCheck className="size-6" aria-hidden="true" />
      </span>
      <h2 className="mt-4 font-display text-xl font-semibold">Teşekkürler, önerin bize ulaştı</h2>
      <p className="mx-auto mt-2 max-w-[52ch] text-muted-foreground">{message}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        {/* Tam sayfa yükleme: form durumu ve "Önerilerim" listesi sıfırlanır */}
        <a href="/kamp-oner" className="inline-flex h-12 items-center rounded-lg border border-border bg-background px-5 font-semibold transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-muted active:scale-[0.97]">
          Başka bir alan öner
        </a>
        <Link href="/harita" className="inline-flex h-12 items-center rounded-lg px-4 font-semibold text-primary underline underline-offset-4">
          Haritaya dön
        </Link>
      </div>
    </div>
  )
}

export function SuggestForm() {
  const [state, action] = useActionState(suggestCampsiteAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const v = state.values ?? {}
  const startLat = v.lat ? Number(v.lat.replace(",", ".")) || null : null
  const startLng = v.lng ? Number(v.lng.replace(",", ".")) || null : null
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: startLat, lng: startLng })
  const { items: nearby, failed: nearbyFailed } = useNearby(coords.lat, coords.lng)
  const err = (k: string) => fieldErrorsOf(state, k)
  const amenities = Object.fromEntries(CAMPSITE_TRISTATE_FIELDS.map((f) => [f, v[f] === "true" ? true : v[f] === "false" ? false : null]))

  if (state.ok && state.message) {
    return (
      <SuccessPanel message={state.message} />
    )
  }

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-8">
      <FormMessage state={state} />

      <section aria-labelledby="oner-temel" className="flex flex-col gap-4">
        <h2 id="oner-temel" className="font-display text-lg font-semibold">
          Alan
        </h2>
        <TextField label="Alanın adı" name="name" defaultValue={v.name} minLength={NAME_MIN} maxLength={NAME_MAX} required errors={err("name")} hint="Bilinen adı yaz; adı yoksa yakındaki köy ya da yer adını kullan." />
        <SelectField name="kind" label="Tür" defaultValue={v.kind || "CAMP_SITE"} options={KIND_OPTIONS} errors={err("kind")} />
      </section>

      <section aria-labelledby="oner-konum" className="flex flex-col gap-3">
        <h2 id="oner-konum" className="font-display text-lg font-semibold">
          Konum
        </h2>
        <LocationPicker
          defaultLat={startLat}
          defaultLng={startLng}
          latErrors={err("lat")}
          lngErrors={err("lng")}
          onChange={(lat, lng) => setCoords({ lat, lng })}
        />
        {nearbyFailed ? (
          <p role="status" className="text-sm text-muted-foreground">
            Yakındaki kamplar denetlenemedi; yine de öneriyi gönderebilirsin.
          </p>
        ) : null}
        {nearby.length > 0 ? (
          <div role="status" className="rounded-xl border border-ember bg-ember/15 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <TriangleAlert className="size-5 shrink-0" aria-hidden="true" />
              Bu alan zaten olabilir
            </p>
            <p className="mt-1 text-[0.9375rem] text-foreground/80">Seçtiğin konumun 300 metre çevresinde şu kamp alanları var. Aynı yerse yeni öneri yerine yorum ya da fotoğraf ekleyebilirsin; farklıysa devam et.</p>
            <ul className="mt-2 flex flex-col gap-1">
              {nearby.map((n) => (
                <li key={n.slug}>
                  <Link href={`/kamp/${n.slug}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1.5 font-medium text-primary underline underline-offset-2">
                    <MapPinned className="size-4" aria-hidden="true" />
                    {n.displayName}
                    <span className="font-normal text-muted-foreground tabular-nums"> · {n.distanceM} m</span>
                    <span className="sr-only"> (yeni sekmede açılır)</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="oner-olanak" className="flex flex-col gap-4">
        <div>
          <h2 id="oner-olanak" className="font-display text-lg font-semibold">
            Olanaklar
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Emin olmadığın her şey “Bilinmiyor” kalsın; tahmin yazma.</p>
        </div>
        <AmenityGrid values={amenities} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="fee" label="Ücret" defaultValue={v.fee || "UNKNOWN"} options={FEE_OPTIONS} errors={err("fee")} />
          <TextField label="Ücret notu" name="feeNote" defaultValue={v.feeNote} maxLength={FEE_NOTE_MAX} optional errors={err("feeNote")} hint="Örn. kişi başı 150 TL, çadır dahil." />
        </div>
      </section>

      <section aria-labelledby="oner-ayrinti" className="flex flex-col gap-4">
        <h2 id="oner-ayrinti" className="font-display text-lg font-semibold">
          Ayrıntılar
        </h2>
        <TextAreaField name="description" label="Açıklama" optional maxLength={DESCRIPTION_MAX} defaultValue={v.description} errors={err("description")} hint="Nasıl bir yer, nasıl gidilir, nelere dikkat etmeli? (en çok 2000 karakter)" />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Web sitesi" name="website" inputMode="url" defaultValue={v.website} optional errors={err("website")} autoComplete="off" hint="https:// yazmasan da olur." />
          <TextField label="Telefon" name="phone" type="tel" defaultValue={v.phone} optional errors={err("phone")} autoComplete="off" />
        </div>
        <TextAreaField name="note" label="Moderatöre not" optional rows={3} maxLength={NOTE_MAX} defaultValue={v.note} errors={err("note")} hint="Yalnızca moderatörler görür; kaynağını ya da kanıtını yazabilirsin." />
      </section>

      <div className="flex flex-col gap-3 border-t pt-6">
        <p className="text-sm text-muted-foreground">Önerin moderatörler onaylayana kadar sitede görünmez. Sonucu bildirim olarak alırsın.</p>
        <SubmitButton pendingLabel="Gönderiliyor…" className="sm:w-auto sm:self-start sm:px-8">
          Öneriyi gönder
        </SubmitButton>
      </div>
    </form>
  )
}
