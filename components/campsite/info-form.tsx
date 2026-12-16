"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef } from "react"
import { CircleCheck } from "lucide-react"

import { FormMessage, SubmitButton, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { FEE_OPTIONS, SelectField, TextAreaField, TriStateField } from "@/components/suggest/fields"
import { buttonVariants } from "@/components/ui/button"
import { submitCampsiteEditAction } from "@/lib/actions/campsite-edit"
import { initialActionState } from "@/lib/actions/types"
import { EDIT_AMENITY_FIELDS, type EditField } from "@/lib/validation/campsite-edit"
import { FEE_NOTE_MAX, HOURS_MAX, NAME_MAX, NOTE_MAX } from "@/lib/validation/suggest"

const QUESTION: Record<(typeof EDIT_AMENITY_FIELDS)[number], string> = {
  hasWater: "Su var mı?",
  hasElectricity: "Elektrik var mı?",
  hasShower: "Duş var mı?",
  hasToilet: "Tuvalet var mı?",
  petsAllowed: "Evcil hayvan alınıyor mu?",
  tentsAllowed: "Çadır kurulabiliyor mu?",
  caravansAllowed: "Karavan girebiliyor mu?",
}
const ANSWERS = { yes: "Evet", no: "Hayır", unknown: "Bilmiyorum" }

const tri = (v: string | undefined) => (v === "true" || v === "false" ? v : "")

/** Kamp bilgisini tamamlama formu. `current`: kampın bugünkü değerleri (form metni olarak; bilinmeyen = ""). */
export function CampsiteInfoForm({ slug, current, owner = false }: { slug: string; current: Record<EditField, string>; owner?: boolean }) {
  const [state, action] = useActionState(submitCampsiteEditAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  useFocusFirstInvalid(formRef, state)
  const v: Record<string, string | undefined> = state.values ?? current
  const err = (k: string) => fieldErrorsOf(state, k)

  if (state.ok) return <SuccessPanel slug={slug} message={state.message} applied={state.applied === true} />

  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-9">
      <input type="hidden" name="slug" value={slug} />
      <FormMessage state={state} />

      <section aria-labelledby="bilgi-olanak" className="flex flex-col gap-4">
        <h2 id="bilgi-olanak" className="font-display text-lg font-semibold">
          Orada ne var?
        </h2>
        <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
          {EDIT_AMENITY_FIELDS.map((f) => (
            <TriStateField key={f} name={f} label={QUESTION[f]} words={ANSWERS} defaultValue={tri(v[f])} />
          ))}
        </div>
      </section>

      <section aria-labelledby="bilgi-ucret" className="flex flex-col gap-4">
        <h2 id="bilgi-ucret" className="font-display text-lg font-semibold">
          Ücret
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="fee" label="Ücretli mi?" defaultValue={v.fee || "UNKNOWN"} options={FEE_OPTIONS} errors={err("fee")} />
          <TextField label="Ne kadar?" name="feeNote" defaultValue={v.feeNote} maxLength={FEE_NOTE_MAX} optional errors={err("feeNote")} hint="Tarihiyle yaz. Örn. çadır 500 TL, Ağustos 2026." />
        </div>
      </section>

      <section aria-labelledby="bilgi-iletisim" className="flex flex-col gap-4">
        <h2 id="bilgi-iletisim" className="font-display text-lg font-semibold">
          Ad ve iletişim
        </h2>
        <TextField label="Alanın adı" name="name" defaultValue={v.name} maxLength={NAME_MAX} optional errors={err("name")} autoComplete="off" hint="Tabelada ya da yörede bilinen adı." />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Telefon" name="phone" type="tel" defaultValue={v.phone} optional errors={err("phone")} autoComplete="off" hint="İşletmenin numarası; kişisel numara yazma." />
          <TextField label="Web sitesi" name="website" inputMode="url" defaultValue={v.website} optional errors={err("website")} autoComplete="off" />
        </div>
        <TextField label="Açık olduğu zamanlar" name="openingHours" defaultValue={v.openingHours} maxLength={HOURS_MAX} optional errors={err("openingHours")} autoComplete="off" hint="Örn. Mayıs-Ekim arası." />
      </section>

      <section aria-labelledby="bilgi-not">
        <h2 id="bilgi-not" className="sr-only">
          Not
        </h2>
        <TextAreaField name="note" label="Moderatöre not" optional rows={3} maxLength={NOTE_MAX} defaultValue={v.note} errors={err("note")} hint="Ne zaman gittin, nereden biliyorsun? Alan kapandıysa ya da yazan bir bilgi silinmeliyse buraya yaz. Yalnızca moderatörler görür." />
      </section>

      <SubmitButton pendingLabel="Gönderiliyor…" className="sm:w-auto sm:self-start sm:px-8">
        {owner ? "Güncelle" : "Bilgileri gönder"}
      </SubmitButton>
    </form>
  )
}

/** Gönderim sonrası teşekkür. Uzun form kısa panele dönüşür: panel görüş alanına getirilir ve kısa bir girişle belirir. */
function SuccessPanel({ slug, message, applied }: { slug: string; message?: string; applied: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center" })
  }, [])
  return (
    <div ref={ref} role="status" className="rounded-2xl bg-secondary/60 p-6 text-center sm:p-8 animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out-strong">
      <CircleCheck className="mx-auto size-10 text-primary" aria-hidden="true" />
      <h2 className="mt-3 font-display text-xl font-semibold">{applied ? "Bilgilerin yayında" : "Teşekkürler, bilgiler bize ulaştı"}</h2>
      <p className="mx-auto mt-2 max-w-[48ch] text-muted-foreground">{message}</p>
      <Link href={`/kamp/${slug}`} className={buttonVariants({ size: "lg", className: "mt-5" })}>
        {applied ? "Kamp sayfasında gör" : "Kamp sayfasına dön"}
      </Link>
    </div>
  )
}
