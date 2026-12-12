"use client"

import { useActionState, useEffect, useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { CircleAlert, CircleCheck, ImagePlus, Loader2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { deletePhotoAction } from "@/lib/actions/photos"
import { initialActionState } from "@/lib/actions/types"
import type { OwnPhoto } from "@/lib/services/photos"
import { CAPTION_MAX } from "@/lib/services/photo-limits"
import { cn } from "@/lib/utils"

type Item = {
  key: string
  file: File
  preview: string
  caption: string
  state: "ready" | "uploading" | "done" | "pending" | "error"
  message?: string
}

const MAX_SIDE = 2000

/** Telefon fotoğraflarını yüklemeden önce küçült (zayıf bağlantıda hızlı); başarısız olursa orijinali gönder. */
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    if (scale === 1 && file.size < 4 * 1024 * 1024 && file.type === "image/jpeg") {
      bmp.close()
      return file
    }
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    bmp.close()
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.86))
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file
  } catch {
    return file
  }
}

export function PhotoUploader({ slug }: { slug: string }) {
  const router = useRouter()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)
  const itemsRef = useRef(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), [])

  const patch = (key: string, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...p } : i)))

  function add(files: FileList | null) {
    if (!files) return
    const next: Item[] = Array.from(files)
      .slice(0, 8)
      .map((file) => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file), caption: "", state: "ready" as const }))
    setItems((cur) => [...cur.filter((i) => i.state !== "ready" || false), ...next])
    if (inputRef.current) inputRef.current.value = ""
  }

  async function uploadAll() {
    setBusy(true)
    for (const it of itemsRef.current.filter((i) => i.state === "ready" || i.state === "error")) {
      patch(it.key, { state: "uploading", message: undefined })
      try {
        const small = await shrink(it.file)
        const fd = new FormData()
        fd.set("file", small)
        fd.set("caption", it.caption)
        const res = await fetch(`/api/campsites/${slug}/photos`, { method: "POST", body: fd })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; status?: string; message?: string }
        if (res.ok && json.ok) patch(it.key, { state: json.status === "PENDING" ? "pending" : "done" })
        else patch(it.key, { state: "error", message: json.message ?? "Yüklenemedi." })
      } catch {
        patch(it.key, { state: "error", message: "Bağlantı sorunu. Tekrar dene." })
      }
    }
    setBusy(false)
    router.refresh()
  }

  const waiting = items.filter((i) => i.state === "ready" || i.state === "error").length
  const anyPending = items.some((i) => i.state === "pending")

  return (
    <div className="flex flex-col gap-5">
      <label
        htmlFor={inputId}
        className="flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-input bg-secondary/50 p-6 text-center transition-[background-color,border-color,transform,translate,scale] duration-150 ease-out-strong hover:border-primary/50 hover:bg-accent/60 active:scale-[0.99] has-[:focus-visible]:border-primary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
      >
        <ImagePlus aria-hidden="true" className="size-8 text-primary" />
        <span className="font-display text-lg font-semibold">Fotoğraf seç</span>
        <span className="text-sm text-muted-foreground">JPEG, PNG veya WebP. Bir seferde en çok 8 tane.</span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(e) => add(e.currentTarget.files)}
        />
      </label>

      {items.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {items.map((it) => (
            <li key={it.key} className="flex gap-3 rounded-xl border bg-card p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.preview} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={it.caption}
                  maxLength={CAPTION_MAX}
                  disabled={it.state !== "ready" && it.state !== "error"}
                  onChange={(e) => patch(it.key, { caption: e.currentTarget.value })}
                  placeholder="Açıklama (isteğe bağlı)"
                  aria-label="Fotoğraf açıklaması"
                  className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
                />
                <p className={cn("mt-1.5 flex items-center gap-1.5 text-sm", it.state === "error" ? "font-medium text-destructive" : "text-muted-foreground")} role={it.state === "error" ? "alert" : undefined}>
                  {it.state === "uploading" ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : null}
                  {it.state === "done" || it.state === "pending" ? <CircleCheck aria-hidden="true" className="size-4 text-primary" /> : null}
                  {it.state === "error" ? <CircleAlert aria-hidden="true" className="size-4" /> : null}
                  {it.state === "ready" && "Hazır"}
                  {it.state === "uploading" && "Yükleniyor…"}
                  {it.state === "done" && "Yüklendi, yayında."}
                  {it.state === "pending" && "Yüklendi. Onaydan sonra yayında görünecek."}
                  {it.state === "error" && it.message}
                </p>
              </div>
              {it.state === "ready" || it.state === "error" ? (
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(it.preview)
                    setItems((cur) => cur.filter((i) => i.key !== it.key))
                  }}
                  aria-label="Listeden çıkar"
                  className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.95]"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {anyPending ? (
        <p className="rounded-xl border border-dashed p-4 text-[0.9375rem] text-muted-foreground">
          Yeni üyelerin fotoğrafları yayına girmeden önce kontrol edilir. Birkaç onaylı katkın olunca fotoğrafların hemen yayınlanır.
        </p>
      ) : null}

      <Button type="button" size="lg" disabled={busy || waiting === 0} aria-busy={busy} onClick={uploadAll} className="w-full sm:w-auto">
        {busy ? (
          <>
            <Loader2 aria-hidden="true" className="animate-spin" />
            Yükleniyor…
          </>
        ) : waiting > 1 ? (
          `${waiting} fotoğrafı yükle`
        ) : (
          "Fotoğrafı yükle"
        )}
      </Button>
    </div>
  )
}

function OwnPhotoRow({ p }: { p: OwnPhoto }) {
  const [state, action, pending] = useActionState(deletePhotoAction, initialActionState)
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.url} alt={p.caption ?? "Yüklediğin fotoğraf"} className="size-20 shrink-0 rounded-lg object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate">{p.caption ?? <span className="text-muted-foreground">Açıklama yok</span>}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {p.status === "PUBLISHED" ? "Yayında" : p.status === "PENDING" ? "Onay bekliyor" : "Gizlendi"}
        </p>
        {state.message && !state.ok ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {state.message}
          </p>
        ) : null}
      </div>
      <form action={action}>
        <input type="hidden" name="id" value={p.id} />
        <Button type="submit" variant="outline" size="lg" disabled={pending} aria-label="Fotoğrafı sil">
          {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : "Sil"}
        </Button>
      </form>
    </li>
  )
}

export function OwnPhotoList({ photos }: { photos: OwnPhoto[] }) {
  if (photos.length === 0) return null
  return (
    <section aria-labelledby="fotolarim" className="mt-10">
      <h2 id="fotolarim" className="font-display text-xl font-semibold">
        Yüklediklerin
      </h2>
      <ul className="mt-3 flex flex-col gap-3">
        {photos.map((p) => (
          <OwnPhotoRow key={p.id} p={p} />
        ))}
      </ul>
    </section>
  )
}
