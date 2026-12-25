"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"
import { Star } from "lucide-react"

import { FormMessage, SubmitButton, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { STAYED_EVENT } from "@/components/campsite/camp-status-buttons"
import { saveReviewAction } from "@/lib/actions/reviews"
import { initialActionState } from "@/lib/actions/types"
import { STAY_TYPE_LABEL, STAY_TYPES } from "@/lib/validation/review"
import { cn } from "@/lib/utils"

const SCALE = ["Kötü", "Zayıf", "Orta", "İyi", "Harika"]

function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <p id={id} role="alert" className="text-sm font-medium text-destructive">
      {errors[0]}
    </p>
  ) : null
}

/** "Gittin mi? Puan ver": tam formla aynı sunucu eylemi, metin boş. Ay ve kalış türü önceden seçilmez. */
export function QuickRateForm({ slug, months }: { slug: string; months: { value: string; label: string }[] }) {
  const [state, action] = useActionState(saveReviewAction, initialActionState)
  const formRef = useRef<HTMLFormElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [stars, setStars] = useState(0)
  const [prompted, setPrompted] = useState(false)
  // Kutuda seçilenler tam forma taşınsın.
  const [picked, setPicked] = useState("")
  useFocusFirstInvalid(formRef, state)

  useEffect(() => {
    function reveal() {
      const box = boxRef.current
      if (!box) return
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      box.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" })
      box.focus({ preventScroll: true })
    }
    function onStayed() {
      setPrompted(true)
      reveal()
    }
    // Kutu sayfaya sonradan aktığı için tarayıcının kendi çapa kaydırması onu kaçırabilir.
    if (window.location.hash === "#puan-ver") reveal()
    window.addEventListener(STAYED_EVENT, onStayed)
    window.addEventListener("hashchange", onHash)
    function onHash() {
      if (window.location.hash === "#puan-ver") reveal()
    }
    return () => {
      window.removeEventListener(STAYED_EVENT, onStayed)
      window.removeEventListener("hashchange", onHash)
    }
  }, [])

  const v = state.values
  const err = (k: string) => fieldErrorsOf(state, k)

  return (
    <div
      id="puan-ver"
      ref={boxRef}
      tabIndex={-1}
      role="group"
      aria-labelledby="puan-ver-baslik"
      className={cn(
        "mt-3 scroll-mt-24 rounded-2xl border bg-card p-4 outline-none transition-[border-color,box-shadow] duration-200 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 sm:p-5",
        prompted && "border-primary ring-3 ring-primary/20"
      )}
    >
      <h3 id="puan-ver-baslik" className="font-display text-lg leading-tight font-semibold">
        {prompted ? "Nasıldı? 10 saniyede puan ver." : "Gittin mi? Puan ver"}
      </h3>
      <form
        ref={formRef}
        action={action}
        onChange={(e) => {
          const fd = new FormData(e.currentTarget)
          const q = new URLSearchParams()
          for (const k of ["overall", "visitedOn", "stayType"]) {
            const value = fd.get(k)
            if (typeof value === "string" && value) q.set(k, value)
          }
          setPicked(q.toString())
        }}
        className="mt-3 flex flex-col gap-4"
      >
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="body" value="" />
        <FormMessage state={state} />

        <fieldset aria-describedby={err("overall") ? "hizli-puan-err" : undefined}>
          <legend className="sr-only">Genel puanın</legend>
          <div className="flex items-center">
            {SCALE.map((word, i) => (
              <label key={word} className="cursor-pointer">
                <input
                  type="radio"
                  name="overall"
                  value={i + 1}
                  required
                  defaultChecked={v?.overall === String(i + 1)}
                  onChange={() => setStars(i + 1)}
                  aria-invalid={err("overall") && i === 0 ? true : undefined}
                  className="peer sr-only"
                />
                <span className="flex size-12 items-center justify-center rounded-lg transition-[transform,translate,scale] duration-150 ease-out-strong peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 active:scale-[0.92]">
                  <Star aria-hidden="true" className={cn("size-8 transition-colors duration-150", i < stars ? "fill-ember text-ember" : "text-muted-foreground")} />
                </span>
                <span className="sr-only">
                  {i + 1} puan, {word}
                </span>
              </label>
            ))}
            <span aria-hidden="true" className="ml-2 text-sm font-medium text-muted-foreground">
              {stars ? SCALE[stars - 1] : ""}
            </span>
          </div>
          <FieldError id="hizli-puan-err" errors={err("overall")} />
        </fieldset>

        <div className="flex flex-col gap-1.5 sm:max-w-xs">
          <label htmlFor="hizli-ay" className="text-[0.9375rem] font-medium">
            Ne zaman gittin?
          </label>
          <select
            key={v?.visitedOn ?? ""}
            id="hizli-ay"
            name="visitedOn"
            required
            defaultValue={v?.visitedOn ?? ""}
            aria-invalid={err("visitedOn") ? true : undefined}
            aria-describedby={err("visitedOn") ? "hizli-ay-err" : undefined}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="" disabled>
              Ay seç
            </option>
            {months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          <FieldError id="hizli-ay-err" errors={err("visitedOn")} />
        </div>

        <fieldset aria-describedby={err("stayType") ? "hizli-kalis-err" : undefined}>
          <legend className="mb-1.5 text-[0.9375rem] font-medium">Nasıl kaldın?</legend>
          <div className="flex flex-wrap gap-2">
            {STAY_TYPES.map((t, i) => (
              <label key={t} className="cursor-pointer">
                <input
                  type="radio"
                  name="stayType"
                  value={t}
                  required
                  defaultChecked={v?.stayType === t}
                  aria-invalid={err("stayType") && i === 0 ? true : undefined}
                  className="peer sr-only"
                />
                <span className="inline-flex min-h-11 items-center rounded-full border bg-card px-4 text-sm font-medium transition-[background-color,border-color,color,transform,translate,scale] duration-150 ease-out-strong select-none hover:bg-muted peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 active:scale-[0.97]">
                  {STAY_TYPE_LABEL[t]}
                </span>
              </label>
            ))}
          </div>
          <FieldError id="hizli-kalis-err" errors={err("stayType")} />
        </fieldset>

        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
          <SubmitButton pendingLabel="Kaydediliyor…" className="sm:w-auto">
            Puanı gönder
          </SubmitButton>
          <Link href={`/kamp/${slug}/yorum${picked ? `?${picked}` : ""}`} className="prose-link inline-flex min-h-11 items-center justify-center text-[0.9375rem]">
            Birkaç cümle eklemek ister misin?
          </Link>
        </div>
      </form>
    </div>
  )
}
