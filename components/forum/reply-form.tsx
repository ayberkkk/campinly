"use client"

import { useActionState, useEffect, useRef } from "react"
import { Quote, X } from "lucide-react"

import { FormMessage, SubmitButton, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { BodyField } from "@/components/forum/body-field"
import { PhotoField, type PhotoFieldHandle } from "@/components/forum/photo-field"
import { useReplyQuote } from "@/components/forum/reply-context"
import { createPostAction } from "@/lib/actions/forum"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import { POST_BODY_MIN } from "@/lib/validation/forum"

/** Yanıt formu (konu sayfasının altı). Alıntı seçiliyse üstte şerit olarak görünür. */
export function ReplyForm({ topicId, totalPosts }: { topicId: string; totalPosts: number }) {
  const { quote, setQuote } = useReplyQuote()
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const photosRef = useRef<PhotoFieldHandle>(null)
  // Başarıda eylem yazılan iletiye yönlendirir (redirect), bu yüzden istemciye dönüş olmaz: sayfa yeni
  // ileti sayısıyla yeniden çizilince (totalPosts değişir) ve gönderim bizdense formu ve alıntıyı sıfırla.
  const submitted = useRef(false)
  const [state, formAction] = useActionState(async (prev: ActionState, fd: FormData) => {
    submitted.current = true
    const res = await createPostAction(prev, fd)
    submitted.current = false
    return res
  }, initialActionState)

  useEffect(() => {
    if (!submitted.current) return
    submitted.current = false
    formRef.current?.reset()
    photosRef.current?.clear()
    setQuote(null)
  }, [totalPosts, setQuote])

  // "Alıntıla" ile gelince forma kaydır ve metin alanına odaklan
  const quoteId = quote?.id
  useEffect(() => {
    if (!quoteId) return
    formRef.current?.scrollIntoView({ block: "center" })
    areaRef.current?.focus({ preventScroll: true })
  }, [quoteId])

  useFocusFirstInvalid(formRef, state)

  return (
    <form ref={formRef} action={formAction} aria-labelledby="yanit-baslik" className="flex scroll-mt-20 flex-col gap-4 rounded-2xl bg-card p-5 sm:p-6">
      <h2 id="yanit-baslik" className="font-display text-[1.375rem] leading-tight font-semibold">
        Yanıt yaz
      </h2>
      <input type="hidden" name="topicId" value={topicId} />
      {quote ? <input type="hidden" name="quotedPostId" value={quote.id} /> : null}
      <FormMessage state={state} />
      {quote ? (
        <div key={quote.id} className="flex items-start gap-2 rounded-xl bg-accent/60 p-3 animate-in fade-in-0 zoom-in-95 duration-200 ease-out-strong">
          <Quote className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold">{quote.authorName}</span> adlı üyenin iletisini alıntılıyorsun
            <span className="mt-0.5 block text-muted-foreground">{quote.excerpt}</span>
          </p>
          <button
            type="button"
            onClick={() => setQuote(null)}
            className="-m-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none transition-[transform,translate,scale,background-color,color] duration-150 ease-out-strong hover:bg-background active:scale-[0.95] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <X className="size-4" aria-hidden="true" />
            <span className="sr-only">Alıntıyı kaldır</span>
          </button>
        </div>
      ) : null}
      <BodyField
        label="Yanıtın"
        hideLabel
        textareaRef={areaRef}
        textareaId="yanit-metni"
        defaultValue={state.values?.body}
        minLength={POST_BODY_MIN}
        errors={fieldErrorsOf(state, "body")}
        rows={5}
        placeholder="Nazik ve somut ol; bildiğin yeri, tarihi, deneyimi yaz."
      />
      <PhotoField ref={photosRef} errors={fieldErrorsOf(state, "photoIds")} />
      <SubmitButton pendingLabel="Gönderiliyor…" className="sm:w-auto">
        Yanıtı gönder
      </SubmitButton>
    </form>
  )
}
