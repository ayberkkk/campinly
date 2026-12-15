"use client"

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react"
import { Pencil, Quote, ThumbsUp, Trash2 } from "lucide-react"

import { FormMessage, TextField, fieldErrorsOf, useFocusFirstInvalid } from "@/components/auth/form-parts"
import { BodyField } from "@/components/forum/body-field"
import { PhotoField } from "@/components/forum/photo-field"
import { useReplyQuote } from "@/components/forum/reply-context"
import { chip } from "@/components/campsite/review-social-buttons"
import { Button } from "@/components/ui/button"
import { deletePostAction, editPostAction, toggleLikeAction } from "@/lib/actions/forum"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import type { OwnPostPhoto } from "@/lib/services/forum-photos"
import { formatCount } from "@/lib/ui/campsite-format"
import { FIRST_POST_BODY_MIN, POST_BODY_MIN, TOPIC_TITLE_MAX, TOPIC_TITLE_MIN } from "@/lib/validation/forum"
import { cn } from "@/lib/utils"

export function LikeCount({ count }: { count: number }) {
  if (count <= 0) return null
  return <span className="px-3 text-sm text-muted-foreground tabular-nums">{formatCount(count)} beğeni</span>
}

/** Beğeni: iyimser güncelleme, hata olursa geri alınır. */
export function LikeButton({ postId, initialOn, initialCount }: { postId: string; initialOn: boolean; initialCount: number }) {
  const [on, setOn] = useState(initialOn)
  const [count, setCount] = useState(Math.max(initialCount, initialOn ? 1 : 0))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle() {
    if (pending) return
    const next = !on
    setOn(next)
    setCount((c) => Math.max(0, c + (next ? 1 : -1)))
    setError(null)
    const fd = new FormData()
    fd.set("postId", postId)
    fd.set("on", next ? "1" : "0")
    startTransition(async () => {
      const res = await toggleLikeAction(initialActionState, fd).catch(() => ({ ok: false, message: "Bağlantı sorunu; tekrar dene." }) as ActionState)
      if (!res.ok) {
        setOn(!next)
        setCount((c) => Math.max(0, c + (next ? -1 : 1)))
        setError(res.message ?? "Kaydedilemedi.")
      }
    })
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <button type="button" onClick={toggle} aria-disabled={pending || undefined} aria-pressed={on} className={cn(chip, "aria-disabled:opacity-60", on && "text-primary")}>
        <span key={on ? "on" : "off"} className="inline-flex animate-in duration-150 ease-out-strong fade-in zoom-in-95 motion-reduce:animate-none">
          <ThumbsUp className="size-4" aria-hidden fill={on ? "currentColor" : "none"} />
        </span>
        Beğen{count > 0 ? <span className="tabular-nums"> · {formatCount(count)}</span> : null}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  )
}

/** "Alıntıla": yanıt formunu alıntıyla doldurur ve oraya odaklanır. */
export function QuoteButton({ postId, authorName, excerpt }: { postId: string; authorName: string; excerpt: string }) {
  const { setQuote } = useReplyQuote()
  return (
    <button type="button" className={chip} onClick={() => setQuote({ id: postId, authorName, excerpt })}>
      <Quote className="size-4" aria-hidden />
      Alıntıla
      <span className="sr-only"> ({authorName})</span>
    </button>
  )
}

/** İleti düzenleme: altında açılan form; ilk iletide başlık da düzenlenir. */
export function EditPostButton({ postId, initialBody, initialTitle, photos }: { postId: string; initialBody: string; initialTitle?: string; photos: OwnPostPhoto[] }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await editPostAction(prev, fd)
    if (res.ok) {
      setOpen(false)
      // Form kapanınca odak "Düzenle" düğmesine döner
      requestAnimationFrame(() => triggerRef.current?.focus())
    }
    return res
  }, initialActionState)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) areaRef.current?.focus()
  }, [open])
  useFocusFirstInvalid(formRef, state)

  return (
    <>
      <button ref={triggerRef} type="button" className={chip} aria-expanded={open} aria-controls={`${id}-form`} onClick={() => setOpen((o) => !o)}>
        <Pencil className="size-4" aria-hidden />
        Düzenle
      </button>
      {open ? (
        <form ref={formRef} id={`${id}-form`} action={formAction} className="order-last mt-2 flex basis-full flex-col gap-4 rounded-xl border bg-card p-3.5 animate-in fade-in-0 slide-in-from-top-1 duration-200 ease-out-strong">
          <input type="hidden" name="postId" value={postId} />
          <FormMessage state={state} />
          {initialTitle !== undefined ? (
            <TextField
              label="Konu başlığı"
              name="title"
              required
              minLength={TOPIC_TITLE_MIN}
              maxLength={TOPIC_TITLE_MAX}
              defaultValue={state.values?.title ?? initialTitle}
              errors={fieldErrorsOf(state, "title")}
            />
          ) : null}
          <BodyField
            label="İletin"
            textareaRef={areaRef}
            defaultValue={state.values?.body ?? initialBody}
            minLength={initialTitle !== undefined ? FIRST_POST_BODY_MIN : POST_BODY_MIN}
            errors={fieldErrorsOf(state, "body")}
            rows={6}
          />
          <PhotoField initial={photos} errors={fieldErrorsOf(state, "photoIds")} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Kaydediliyor…" : "Değişiklikleri kaydet"}
            </Button>
            <Button type="button" size="lg" variant="ghost" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
          </div>
        </form>
      ) : null}
    </>
  )
}

/** Silme: satır içi onay (window.confirm yok). İlk ileti silinince konu da kaldırılır. */
export function DeletePostButton({ postId, isFirstPost }: { postId: string; isFirstPost: boolean }) {
  const [confirming, setConfirming] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const moved = useRef(false)
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await deletePostAction(prev, fd)
    // İleti kalkınca odak sayfadaki "İletiler" başlığına gider (gövdeye düşmesin)
    if (res.ok) requestAnimationFrame(() => document.getElementById("iletiler-baslik")?.focus())
    return res
  }, initialActionState)

  // Onay açılınca odak güvenli seçeneğe ("Vazgeç"), kapanınca "Sil" düğmesine
  useEffect(() => {
    if (!moved.current) return
    if (confirming) cancelRef.current?.focus()
    else triggerRef.current?.focus()
  }, [confirming])

  function setConfirm(v: boolean) {
    moved.current = true
    setConfirming(v)
  }

  if (!confirming) {
    return (
      <button ref={triggerRef} type="button" className={chip} onClick={() => setConfirm(true)}>
        <Trash2 className="size-4" aria-hidden />
        Sil
      </button>
    )
  }
  return (
    <form action={formAction} className="order-last flex basis-full flex-wrap items-center gap-1 text-sm" role="group" aria-label="Silme onayı">
      <input type="hidden" name="postId" value={postId} />
      <span className="px-3 font-medium">{isFirstPost ? "İlk ileti silinirse konu da kaldırılır. Silinsin mi?" : "İleti silinsin mi?"}</span>
      <button type="submit" aria-disabled={pending || undefined} onClick={(e) => pending && e.preventDefault()} className={cn(chip, "text-destructive hover:text-destructive aria-disabled:opacity-60")}>
        {pending ? "Siliniyor…" : "Evet, sil"}
      </button>
      <button ref={cancelRef} type="button" className={chip} onClick={() => setConfirm(false)}>
        Vazgeç
      </button>
      {state.message && !state.ok ? (
        <span role="alert" className="px-3 text-destructive">
          {state.message}
        </span>
      ) : null}
    </form>
  )
}
