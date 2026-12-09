"use client"

import { useId, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { CircleAlert, CircleCheck, Loader2 } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { initialActionState } from "@/lib/actions/types"
import { removeAvatarAction } from "@/lib/actions/account"
import { AVATAR_ACCEPT, AVATAR_MAX_BYTES, AVATAR_MAX_MB } from "@/lib/validation/account"
import { cn } from "@/lib/utils"

const MAX_BYTES = AVATAR_MAX_BYTES
const ACCEPT = AVATAR_ACCEPT
const ENDPOINT = "/api/account/avatar"

type Result = { ok: boolean; message: string }

/** Profil fotoğrafı: seç, anında yükle (sunucu 256×256 kare kırpar), kaldır. */
export function AvatarEditor({ src, initial, canRemove }: { src: string | null; initial: string; canRemove: boolean }) {
  const router = useRouter()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  async function send(method: "POST" | "DELETE", file?: File) {
    setBusy(method === "POST" ? "upload" : "remove")
    setResult(null)
    try {
      let ok: boolean
      let message: string
      if (method === "DELETE") {
        const res = await removeAvatarAction(initialActionState, new FormData())
        ok = res.ok === true
        message = res.message ?? (ok ? "Fotoğrafın kaldırıldı." : "Kaldırılamadı. Tekrar dene.")
      } else {
        const fd = new FormData()
        fd.set("file", file!)
        const res = await fetch(ENDPOINT, { method: "POST", body: fd })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string }
        ok = res.ok && json.ok !== false
        message = ok ? "Fotoğrafın güncellendi." : (json.message ?? "Yüklenemedi. Biraz sonra tekrar dene.")
      }
      if (ok) {
        if (method === "DELETE") setPreview(null)
        startTransition(() => router.refresh())
      } else {
        setPreview(null)
      }
      setResult({ ok, message })
    } catch {
      setPreview(null)
      setResult({ ok: false, message: "Bağlantı sorunu. Tekrar dene." })
    } finally {
      setBusy(null)
    }
  }

  function onPick(files: FileList | null) {
    const file = files?.[0]
    if (inputRef.current) inputRef.current.value = ""
    if (!file) return
    if (!ACCEPT.split(",").includes(file.type)) {
      setResult({ ok: false, message: "Yalnızca JPEG, PNG veya WebP dosyası seçebilirsin." })
      return
    }
    if (file.size > MAX_BYTES) {
      setResult({ ok: false, message: `Dosya çok büyük. En çok ${AVATAR_MAX_MB} MB olabilir.` })
      return
    }
    setPreview((old) => {
      if (old) URL.revokeObjectURL(old)
      return URL.createObjectURL(file)
    })
    void send("POST", file)
  }

  const shown = preview ?? src
  const hasPhoto = Boolean(shown) && (canRemove || preview)

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
      <Avatar className={cn("size-20 shrink-0", busy && "opacity-60")}>
        {shown ? <AvatarImage src={shown} alt="" /> : null}
        <AvatarFallback className="bg-primary text-3xl font-semibold text-primary-foreground">{initial}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={inputId}
            className={cn(
              "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border bg-card px-4 text-[0.9375rem] font-semibold transition-colors hover:bg-accent has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              busy && "pointer-events-none opacity-50",
            )}
          >
            {busy === "upload" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            {busy === "upload" ? "Yükleniyor…" : shown ? "Fotoğrafı değiştir" : "Fotoğraf yükle"}
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              accept={ACCEPT}
              className="sr-only"
              disabled={busy !== null}
              onChange={(e) => onPick(e.currentTarget.files)}
            />
          </label>
          {hasPhoto ? (
            <Button type="button" variant="ghost" size="lg" disabled={busy !== null} onClick={() => void send("DELETE")}>
              {busy === "remove" ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
              {busy === "remove" ? "Kaldırılıyor…" : "Kaldır"}
            </Button>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">JPEG, PNG veya WebP, en çok {AVATAR_MAX_MB} MB. Kare olarak kırpılır.</p>
        <p
          role={result?.ok === false ? "alert" : "status"}
          className={cn("flex items-start gap-1.5 text-sm", result ? (result.ok ? "text-foreground" : "font-medium text-destructive") : "hidden")}
        >
          {result ? (
            <>
              {result.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /> : <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
              <span>{result.message}</span>
            </>
          ) : null}
        </p>
      </div>
    </div>
  )
}
