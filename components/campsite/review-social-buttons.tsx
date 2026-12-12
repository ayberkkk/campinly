"use client"

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react"
import { Flag, MessageSquareReply, ThumbsUp, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { deleteReplyAction, replyAction, reportAction, toggleHelpfulAction } from "@/lib/actions/review-social"
import { initialActionState, type ActionState } from "@/lib/actions/types"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"
import { REPLY_MAX, REPORT_NOTE_MAX, REPORT_REASON_LABEL, REPORT_REASONS, type ReportTargetValue } from "@/lib/validation/social"

export const chip =
  "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-[color,background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-muted hover:text-foreground active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"

/** Şikâyet diyaloğu başlığındaki nesne eki ("Bu ___ şikâyet et"). */
const REPORT_WHAT: Record<string, string> = {
  REVIEW: "yorumu",
  REVIEW_REPLY: "yanıtı",
  FORUM_TOPIC: "konuyu",
  FORUM_POST: "iletiyi",
}

export function HelpfulCount({ count }: { count: number }) {
  if (count <= 0) return null
  return <span className="text-sm text-muted-foreground tabular-nums">{formatCount(count)} kişi faydalı buldu</span>
}

/** Faydalı oyu: iyimser güncelleme, hata olursa geri alınır. */
export function HelpfulButton({ reviewId, initialOn, initialCount }: { reviewId: string; initialOn: boolean; initialCount: number }) {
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
    fd.set("reviewId", reviewId)
    fd.set("on", next ? "1" : "0")
    startTransition(async () => {
      const res = await toggleHelpfulAction(initialActionState, fd).catch(() => ({ ok: false, message: "Bağlantı sorunu; tekrar dene." }) as ActionState)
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
        <ThumbsUp className="size-4" aria-hidden fill={on ? "currentColor" : "none"} />
        Faydalı{count > 0 ? <span className="tabular-nums"> · {formatCount(count)}</span> : null}
      </button>
      {error ? (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </span>
  )
}

/** "Yanıtla": tıklanınca altında açılan form. Gönderim sonrası sayfa önbelleği tazelenir, yanıt listede görünür. */
export function ReplyComposer({ reviewId, authorName }: { reviewId: string; authorName: string }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await replyAction(prev, fd)
    if (res.ok) setOpen(false)
    return res
  }, initialActionState)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) areaRef.current?.focus()
  }, [open])

  const err = state.fieldErrors?.body?.[0]
  return (
    <>
      <button type="button" className={chip} aria-expanded={open} aria-controls={`${id}-form`} onClick={() => setOpen((o) => !o)}>
        <MessageSquareReply className="size-4" aria-hidden />
        Yanıtla
      </button>
      {open ? (
        <form id={`${id}-form`} action={formAction} className="order-last mt-2 basis-full">
          <input type="hidden" name="reviewId" value={reviewId} />
          <label htmlFor={`${id}-body`} className="sr-only">
            {authorName} adlı üyenin yorumuna yanıtın
          </label>
          <Textarea
            ref={areaRef}
            id={`${id}-body`}
            name="body"
            rows={3}
            maxLength={REPLY_MAX}
            required
            defaultValue={state.values?.body}
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? `${id}-err` : undefined}
            placeholder="Nazik ve somut ol: ne zaman gittin, ne gördün?"
          />
          {err || state.message ? (
            <p id={`${id}-err`} role="alert" className="mt-1 text-sm text-destructive">
              {err ?? state.message}
            </p>
          ) : null}
          <div className="mt-2 flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Gönderiliyor…" : "Yanıtı gönder"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Vazgeç
            </Button>
          </div>
        </form>
      ) : null}
    </>
  )
}

export function DeleteReplyButton({ replyId }: { replyId: string }) {
  const [confirming, setConfirming] = useState(false)
  const [state, formAction, pending] = useActionState(deleteReplyAction, initialActionState)
  if (!confirming) {
    return (
      <button type="button" className={cn(chip, "min-h-9 px-2 text-xs")} onClick={() => setConfirming(true)}>
        <Trash2 className="size-3.5" aria-hidden />
        Sil
      </button>
    )
  }
  return (
    <form action={formAction} className="inline-flex flex-wrap items-center gap-1 text-xs">
      <input type="hidden" name="replyId" value={replyId} />
      <span className="font-medium">Yanıt silinsin mi?</span>
      <button type="submit" disabled={pending} className={cn(chip, "min-h-9 px-2 text-xs text-destructive hover:text-destructive")}>
        {pending ? "Siliniyor…" : "Evet, sil"}
      </button>
      <button type="button" disabled={pending} className={cn(chip, "min-h-9 px-2 text-xs")} onClick={() => setConfirming(false)}>
        Vazgeç
      </button>
      {state.message && !state.ok ? (
        <span role="alert" className="text-destructive">
          {state.message}
        </span>
      ) : null}
    </form>
  )
}

/** Şikâyet: sebep + isteğe bağlı not, diyalogda. */
export function ReportButton({ targetType, targetId, small = false }: { targetType: ReportTargetValue; targetId: string; small?: boolean }) {
  const [open, setOpen] = useState(false)
  const [state, formAction, pending] = useActionState(reportAction, initialActionState)
  const id = useId()
  const done = state.ok === true
  const noteErr = state.fieldErrors?.note?.[0]
  const reasonErr = state.fieldErrors?.reason?.[0]
  const what = REPORT_WHAT[targetType] ?? "içeriği"

  return (
    <>
      <button type="button" className={cn(chip, small && "min-h-9 px-2 text-xs")} onClick={() => setOpen(true)} disabled={done}>
        <Flag className={small ? "size-3.5" : "size-4"} aria-hidden />
        {done ? "Şikâyet edildi" : "Şikâyet et"}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Bu {what} şikâyet et</DialogTitle>
            <DialogDescription>Şikâyetin moderatörlere gider; içeriği yazan kişi kimin şikâyet ettiğini görmez.</DialogDescription>
          </DialogHeader>
          {done ? (
            <>
              <p role="status">{state.message}</p>
              <DialogFooter>
                <Button type="button" onClick={() => setOpen(false)}>
                  Tamam
                </Button>
              </DialogFooter>
            </>
          ) : (
            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="targetType" value={targetType} />
              <input type="hidden" name="targetId" value={targetId} />
              <fieldset aria-describedby={reasonErr ? `${id}-reason-err` : undefined}>
                <legend className="mb-2 text-sm font-medium">Sebep</legend>
                <div className="flex flex-col gap-1">
                  {REPORT_REASONS.map((r) => (
                    <label key={r} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 hover:bg-muted">
                      <input type="radio" name="reason" value={r} required defaultChecked={state.values?.reason === r} className="size-4 accent-primary" />
                      {REPORT_REASON_LABEL[r]}
                    </label>
                  ))}
                </div>
                {reasonErr ? (
                  <p id={`${id}-reason-err`} role="alert" className="mt-1 text-sm text-destructive">
                    {reasonErr}
                  </p>
                ) : null}
              </fieldset>
              <div>
                <label htmlFor={`${id}-note`} className="mb-1 block text-sm font-medium">
                  Not <span className="font-normal text-muted-foreground">(isteğe bağlı)</span>
                </label>
                <Textarea
                  id={`${id}-note`}
                  name="note"
                  rows={3}
                  maxLength={REPORT_NOTE_MAX}
                  defaultValue={state.values?.note}
                  aria-invalid={noteErr ? true : undefined}
                  aria-describedby={noteErr ? `${id}-note-err` : undefined}
                />
                {noteErr ? (
                  <p id={`${id}-note-err`} role="alert" className="mt-1 text-sm text-destructive">
                    {noteErr}
                  </p>
                ) : null}
              </div>
              {state.message && !state.ok ? (
                <p role="alert" className="text-sm text-destructive">
                  {state.message}
                </p>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Vazgeç
                </Button>
                <Button type="submit" disabled={pending}>
                  {pending ? "Gönderiliyor…" : "Şikâyeti gönder"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
