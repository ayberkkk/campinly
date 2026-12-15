"use client"

import { useEffect, useId, useImperativeHandle, useRef, useState } from "react"
import { CircleAlert, ImagePlus, Loader2, RotateCcw, X } from "lucide-react"

import type { OwnPostPhoto, PostPhoto } from "@/lib/services/forum-photos"
import { MAX_PHOTOS_PER_POST } from "@/lib/services/photo-limits"
import { shrinkImage } from "@/lib/ui/shrink-image"
import { cn } from "@/lib/utils"

type Item = {
  key: string
  preview: string
  /** Yüklenince dolar; forma `photoIds` olarak gider. */
  id?: string
  /** İletiye daha önce eklenmiş (kaldırınca ancak kaydedilince silinir). */
  saved?: boolean
  file?: File
  state: "uploading" | "ready" | "error"
  message?: string
}

export type PhotoFieldHandle = { clear: () => void }

const release = (list: Item[]) => list.forEach((i) => i.preview.startsWith("blob:") && URL.revokeObjectURL(i.preview))

/**
 * İletiye fotoğraf ekleme: dosya seçilince hemen taslak olarak yüklenir, form gönderilince iletiye bağlanır.
 * Yükleme sürerken form gönderilmez. `initial` verilirse (düzenleme) alan iletinin tüm fotoğraf kümesini yönetir.
 */
export function PhotoField({ initial, errors, ref }: { initial?: OwnPostPhoto[]; errors?: string[]; ref?: React.Ref<PhotoFieldHandle> }) {
  const uid = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<Item[]>(() => (initial ?? []).map((p) => ({ key: p.id, id: p.id, preview: p.thumbUrl, saved: true, state: "ready" })))
  const [note, setNote] = useState<string | null>(null)
  const itemsRef = useRef(items)

  /** Güncel liste ref'te de tutulur: süren yüklemeler ve gönderim denetimi yeniden çizimi beklemez. */
  function update(next: Item[]) {
    itemsRef.current = next
    setItems(next)
  }
  const patch = (key: string, p: Partial<Item>) => update(itemsRef.current.map((i) => (i.key === key ? { ...i, ...p } : i)))

  useImperativeHandle(ref, () => ({
    clear: () => {
      release(itemsRef.current)
      update([])
      setNote(null)
    },
  }))

  // Yükleme bitmeden gönderilirse fotoğraf sessizce kaybolurdu: gönderimi durdur ve söyle.
  useEffect(() => {
    const form = rootRef.current?.closest("form")
    if (!form) return
    const onSubmit = (e: SubmitEvent) => {
      if (itemsRef.current.some((i) => i.state === "uploading")) setNote("Fotoğraflar yükleniyor. Bitince tekrar gönder.")
      else if (itemsRef.current.some((i) => i.state === "error")) setNote("Yüklenemeyen fotoğrafı tekrar dene ya da kaldır.")
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    form.addEventListener("submit", onSubmit, true)
    return () => form.removeEventListener("submit", onSubmit, true)
  }, [])

  function discard(id: string) {
    // Silinemezse taslak 24 saat sonra kendiliğinden temizlenir.
    void fetch(`/api/forum/photos?id=${id}`, { method: "DELETE" }).catch(() => undefined)
  }

  async function upload(key: string, file: File) {
    patch(key, { state: "uploading", message: undefined })
    setNote(null)
    try {
      const fd = new FormData()
      fd.set("file", await shrinkImage(file))
      const res = await fetch("/api/forum/photos", { method: "POST", body: fd })
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; photo?: PostPhoto; message?: string }
      if (!res.ok || !json.photo) return patch(key, { state: "error", message: json.message ?? "Yüklenemedi." })
      // Yüklenirken listeden çıkarıldıysa taslağı bırakma
      if (!itemsRef.current.some((i) => i.key === key)) return discard(json.photo.id)
      patch(key, { state: "ready", id: json.photo.id })
      if (!itemsRef.current.some((i) => i.state === "uploading")) setNote(null)
    } catch {
      patch(key, { state: "error", message: "Bağlantı sorunu. Tekrar dene." })
    }
  }

  async function add(files: FileList | null) {
    if (!files?.length) return
    const room = MAX_PHOTOS_PER_POST - itemsRef.current.length
    const tooMany = files.length > room
    const next = Array.from(files)
      .slice(0, room)
      .map((file): Item => ({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file), state: "uploading" }))
    update([...itemsRef.current, ...next])
    if (inputRef.current) inputRef.current.value = ""
    // Sırayla: fotoğraflar iletide seçildiği sırada görünür.
    for (const it of next) if (itemsRef.current.some((i) => i.key === it.key)) await upload(it.key, it.file!)
    if (tooMany) setNote(`Bir iletiye en çok ${MAX_PHOTOS_PER_POST} fotoğraf eklenir; fazlası alınmadı.`)
  }

  function remove(it: Item) {
    release([it])
    update(itemsRef.current.filter((i) => i.key !== it.key))
    setNote(null)
    if (it.id && !it.saved) discard(it.id)
    // Alan doluysa dosya girdisi kapalıdır; yeniden çizilince açılır.
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const full = items.length >= MAX_PHOTOS_PER_POST
  const uploading = items.filter((i) => i.state === "uploading").length
  const error = errors?.join(" ")

  return (
    <div ref={rootRef} role="group" aria-label="Fotoğraflar" className="flex flex-col gap-2.5">
      {initial ? <input type="hidden" name="photosManaged" value="1" /> : null}
      {items.map((i) => (i.id ? <input key={i.key} type="hidden" name="photoIds" value={i.id} /> : null))}

      {items.length > 0 ? (
        <ul className="flex flex-wrap gap-2.5">
          {items.map((it, n) => (
            <li key={it.key} className="relative size-24 overflow-hidden rounded-xl bg-(--forum-ground) animate-in fade-in-0 zoom-in-95 duration-200 ease-out-strong">
              {/* eslint-disable-next-line @next/next/no-img-element -- yerel önizleme */}
              <img src={it.preview} alt={`Eklenecek fotoğraf ${n + 1}`} className={cn("size-full object-cover transition-opacity duration-150", it.state !== "ready" && "opacity-45")} />
              {it.state === "uploading" ? (
                <span className="absolute inset-0 grid place-items-center">
                  <Loader2 aria-hidden="true" className="size-6 animate-spin text-foreground" />
                </span>
              ) : null}
              {it.state === "error" && it.file ? (
                <button
                  type="button"
                  onClick={() => upload(it.key, it.file!)}
                  className="absolute inset-0 grid place-items-center text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/60 focus-visible:ring-inset"
                  aria-label={`Fotoğraf ${n + 1} yüklenemedi, tekrar dene`}
                >
                  <RotateCcw aria-hidden="true" className="size-6" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => remove(it)}
                aria-label={`Fotoğraf ${n + 1}, kaldır`}
                className="absolute top-0 right-0 grid size-11 place-items-center outline-none transition-[scale] duration-150 ease-out-strong active:scale-[0.95] focus-visible:[&>span]:ring-3 focus-visible:[&>span]:ring-ring/60"
              >
                <span className="grid size-7 place-items-center rounded-full bg-(--forum-ink) text-white">
                  <X aria-hidden="true" className="size-4" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <label
          htmlFor={`${uid}-file`}
          className={cn(
            "relative inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-accent px-4 text-[0.9375rem] font-semibold text-accent-foreground transition-[scale] duration-150 ease-out-strong active:scale-[0.97] has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
            full && "pointer-events-none opacity-50"
          )}
        >
          <ImagePlus aria-hidden="true" className="size-4" />
          Fotoğraf ekle
          <input
            ref={inputRef}
            id={`${uid}-file`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={full}
            aria-describedby={`${uid}-hint`}
            className="sr-only"
            onChange={(e) => void add(e.currentTarget.files)}
          />
        </label>
        <p id={`${uid}-hint`} className="text-sm text-muted-foreground tabular-nums">
          {items.length > 0 ? `${items.length} / ${MAX_PHOTOS_PER_POST}` : `En çok ${MAX_PHOTOS_PER_POST} fotoğraf. Konum bilgisi silinir.`}
        </p>
      </div>
      <p role="status" className="sr-only">
        {uploading > 0 ? `${uploading} fotoğraf yükleniyor` : items.length > 0 ? `${items.length} fotoğraf hazır` : ""}
      </p>
      {items
        .filter((i) => i.state === "error")
        .map((i) => (
          <FieldError key={i.key}>{i.message}</FieldError>
        ))}
      {note ? <FieldError>{note}</FieldError> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  )
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-sm font-medium text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
