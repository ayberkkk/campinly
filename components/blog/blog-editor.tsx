"use client"

import dynamic from "next/dynamic"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState } from "react"
import { Check, ExternalLink, ImagePlus, Loader2 } from "lucide-react"
import { toast } from "sonner"

import { CONTROL_CLASS } from "@/components/admin/control-class"
import { StatusBadge } from "@/components/admin/status-badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { saveBlogPostAction } from "@/lib/actions/blog"
import { BLOG_EXCERPT_MAX, BLOG_FEATURES, BLOG_STOCK, BLOG_TITLE_MAX, BLOG_TOPICS, blogImageUrl, readingMinutes, type BlogTopicSlug } from "@/lib/content/blog"
import { slugify } from "@/lib/slug"
import { shrinkImage } from "@/lib/ui/shrink-image"
import { cn } from "@/lib/utils"
import type { BlogPostInput } from "@/lib/validation/blog"

const Preview = dynamic(() => import("@/components/blog/blog-body").then((m) => m.BlogBody), { loading: () => <p className="text-muted-foreground">Önizleme hazırlanıyor…</p> })

type Status = "DRAFT" | "PUBLISHED"
type Post = Omit<BlogPostInput, "campProvince" | "campFeature" | "topic"> & { id: string; topic: string; campProvince: string | null; campFeature: string | null; status: Status; publishedAt: string | null; updatedAt: string }
type Saved = { id: string | null; status: Status; everPublished: boolean; updatedAt: string | null; data: BlogPostInput }

function toSaved(p: Post | null): Saved {
  const data: BlogPostInput = {
    title: p?.title ?? "",
    slug: p?.slug ?? "",
    excerpt: p?.excerpt ?? "",
    body: p?.body ?? "",
    topic: (p?.topic as BlogTopicSlug | undefined) ?? BLOG_TOPICS[0].slug,
    cover: p?.cover ?? BLOG_STOCK[0],
    coverAlt: p?.coverAlt ?? "",
    campProvince: p?.campProvince ?? "",
    campFeature: (p?.campFeature ?? "") as BlogPostInput["campFeature"],
  }
  return { id: p?.id ?? null, status: p?.status ?? "DRAFT", everPublished: !!p?.publishedAt, updatedAt: p?.updatedAt ?? null, data }
}

type Uploaded = { key: string; url: string; width: number; height: number }

async function upload(file: File): Promise<Uploaded | null> {
  try {
    const fd = new FormData()
    fd.set("file", await shrinkImage(file))
    const res = await fetch("/api/blog/photo", { method: "POST", body: fd })
    const json = (await res.json()) as ({ ok: true } & Uploaded) | { ok: false; message: string }
    if (json.ok) return json
    toast.error(json.message)
  } catch {
    toast.error("Fotoğraf yüklenemedi. Bağlantını kontrol et.")
  }
  return null
}

type ControlProps = { id: string; "aria-invalid"?: true; "aria-describedby"?: string }

function Field({ label, hint, error, count, children }: { label: string; hint?: string; error?: string[]; count?: string; children: (p: ControlProps) => React.ReactNode }) {
  const id = useId()
  const described = [hint && `${id}-i`, error && `${id}-h`].filter(Boolean).join(" ") || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[0.9375rem] font-medium">
          {label}
        </label>
        {count ? <span className="text-sm text-muted-foreground tabular-nums">{count}</span> : null}
      </div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": described })}
      {hint ? (
        <p id={`${id}-i`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-h`} className="text-sm font-medium text-destructive">
          {error.join(" ")}
        </p>
      ) : null}
    </div>
  )
}

function PhotoButton({ label, busy, disabled, onPick }: { label: string; busy: boolean; disabled: boolean; onPick: (f: File) => void }) {
  return (
    <label className="inline-flex h-11 cursor-pointer items-center gap-2 self-start rounded-full bg-secondary px-4 font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      {busy ? <Loader2 aria-hidden="true" className="size-4 animate-spin" /> : <ImagePlus aria-hidden="true" className="size-4" />}
      {busy ? "Yükleniyor…" : label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0]
          e.currentTarget.value = ""
          if (f) onPick(f)
        }}
      />
    </label>
  )
}

/** Blog düzenleyicisi: solda yazı (Markdown) ve önizleme, sağda yayın, arama görünümü, kapak ve kamp bağlantısı. Ctrl/⌘+S kaydeder. */
export function BlogEditor({ post, provinces, mediaBase }: { post: Post | null; provinces: { slug: string; name: string }[]; mediaBase: string }) {
  const router = useRouter()
  const [saved, setSaved] = useState(() => toSaved(post))
  const [data, setData] = useState(saved.data)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState<"save" | "cover" | "photo" | null>(null)
  const busyRef = useRef(false)
  const bodyRef = useRef<HTMLTextAreaElement>(null)

  const dirty = (Object.keys(data) as (keyof BlogPostInput)[]).some((k) => data[k] !== saved.data[k])
  const slug = data.slug || slugify(data.title)
  const words = data.body.split(/\s+/).filter(Boolean).length
  const live = saved.status === "PUBLISHED"

  function set<K extends keyof BlogPostInput>(key: K, value: BlogPostInput[K]) {
    setData((d) => ({ ...d, [key]: value }))
    if (errors[key]) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== key)))
  }

  async function save(status: Status) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy("save")
    try {
      const sent = data
      const res = await saveBlogPostAction({ id: saved.id, baseUpdatedAt: saved.updatedAt, status, data: sent })
      if (!res.ok) {
        setErrors(res.fieldErrors ?? {})
        if (res.fieldErrors?.body) setPreview(false)
        toast.error(res.message)
        setTimeout(() => document.querySelector<HTMLElement>('[data-blog-editor] [aria-invalid="true"]')?.focus(), 50)
        return
      }
      setErrors({})
      setSaved({ id: res.post.id, status: res.post.status, everPublished: res.post.everPublished, updatedAt: res.post.updatedAt, data: { ...sent, slug: res.post.slug } })
      setData((d) => ({ ...d, slug: d.slug === sent.slug ? res.post.slug : d.slug }))
      toast.success(res.message)
      // Yeni yazı: adres kalıcı olsun, düzenleyici yerinde kalsın
      if (!saved.id) window.history.replaceState(null, "", `/admin/blog/${res.post.id}`)
      else router.refresh()
    } catch {
      toast.error("Kaydedilemedi. Bağlantını kontrol edip tekrar dene.")
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const saveRef = useRef(() => {})
  useEffect(() => {
    saveRef.current = () => void save(saved.status)
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault()
        if (!e.repeat) saveRef.current()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Kaydedilmemiş metinle çıkış: sekme kapatma ve site içi bağlantılar
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!a || a.target === "_blank" || e.ctrlKey || e.metaKey || a.getAttribute("href")?.startsWith("#")) return
      if (!window.confirm("Kaydedilmemiş değişikliklerin var. Yine de çıkılsın mı?")) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", onUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [dirty])

  async function addPhoto(file: File, kind: "cover" | "photo") {
    const at = bodyRef.current?.selectionStart ?? data.body.length
    setBusy(kind)
    const up = await upload(file)
    setBusy(null)
    if (!up) return
    if (kind === "cover") return set("cover", up.key)
    const mark = `![Fotoğrafta ne görünüyor, buraya yaz](${up.key}#${up.width}x${up.height})`
    setData((d) => ({ ...d, body: `${d.body.slice(0, at).trimEnd()}\n\n${mark}\n\n${d.body.slice(at).trimStart()}` }))
  }

  const covers = BLOG_STOCK.includes(data.cover) ? BLOG_STOCK : [data.cover, ...BLOG_STOCK]

  return (
    <div data-blog-editor="" className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-5">
        <Field label="Başlık" error={errors.title} count={`${data.title.length} / ${BLOG_TITLE_MAX}`} hint="Aranan kelimeyi başa yaz. 60 karakterden sonrası aramada kesilebilir.">
          {(p) => <Input {...p} value={data.title} maxLength={BLOG_TITLE_MAX} onChange={(e) => set("title", e.currentTarget.value)} className="h-14 font-display text-xl font-semibold md:text-2xl" />}
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Görünüm" className="flex rounded-full bg-secondary p-1">
            {[
              { on: !preview, label: "Yaz", to: false },
              { on: preview, label: "Önizle", to: true },
            ].map((b) => (
              <button key={b.label} type="button" aria-pressed={b.on} onClick={() => setPreview(b.to)} className={cn("h-10 rounded-full px-5 font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50", b.on && "bg-card shadow-sm")}>
                {b.label}
              </button>
            ))}
          </div>
          {!preview ? <PhotoButton label="Fotoğraf ekle" busy={busy === "photo"} disabled={busy !== null} onPick={(f) => void addPhoto(f, "photo")} /> : null}
        </div>
        {preview ? (
          <div className="rounded-2xl bg-card p-5 md:p-8">{data.body.trim() ? <Preview mediaBase={mediaBase}>{data.body}</Preview> : <p className="text-muted-foreground">Henüz metin yok.</p>}</div>
        ) : (
          <Field label="Yazı" error={errors.body} count={`${words} kelime, ${readingMinutes(data.body)} dakika`} hint="Ara başlık için satır başına ##, liste için -, bağlantı için [metin](/kamp-alanlari/mugla) yaz.">
            {(p) => <Textarea {...p} ref={bodyRef} value={data.body} onChange={(e) => set("body", e.currentTarget.value)} className="min-h-[60vh] text-base leading-relaxed md:text-base" />}
          </Field>
        )}
      </div>

      <aside aria-label="Yazı ayarları" className="flex flex-col gap-6 rounded-2xl bg-card p-5 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:overflow-y-auto">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <StatusBadge tone={live ? "ok" : "neutral"}>{live ? "Yayında" : "Taslak"}</StatusBadge>
            <p role="status" className="text-sm text-muted-foreground">
              {dirty ? "Kaydedilmemiş değişiklik var" : saved.id ? "Kaydedildi" : ""}
            </p>
          </div>
          <Button size="lg" aria-disabled={busy !== null || undefined} onClick={() => save("PUBLISHED")}>
            {busy === "save" ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
            {live ? "Değişiklikleri yayınla" : "Yayınla"}
          </Button>
          <Button size="lg" variant="outline" aria-disabled={busy !== null || undefined} onClick={() => save("DRAFT")}>
            {live ? "Yayından kaldır" : "Taslak kaydet"}
          </Button>
          {live ? (
            <a href={`/blog/${saved.data.slug}`} target="_blank" rel="noopener" className="prose-link inline-flex min-h-11 items-center gap-1.5 self-start">
              Yazıyı sitede aç
              <ExternalLink aria-hidden="true" className="size-4" />
            </a>
          ) : null}
        </div>

        <Field label="Özet" error={errors.excerpt} count={`${data.excerpt.length} / ${BLOG_EXCERPT_MAX}`}>
          {(p) => <Textarea {...p} value={data.excerpt} maxLength={BLOG_EXCERPT_MAX} rows={4} onChange={(e) => set("excerpt", e.currentTarget.value)} className="text-base" />}
        </Field>
        <div>
          <p className="text-[0.9375rem] font-medium">Aramada böyle görünür</p>
          <div className="mt-1.5 rounded-xl bg-secondary p-3.5">
            <p className="truncate text-sm text-muted-foreground">campinly / blog / {slug || "adres"}</p>
            <p className="mt-0.5 line-clamp-2 leading-snug font-semibold text-water">{data.title || "Başlık"}</p>
            <p className="mt-1 line-clamp-3 text-sm">{data.excerpt || "Özet burada görünür."}</p>
          </div>
        </div>
        <Field label="Adres" error={errors.slug} hint={saved.everPublished ? "Yayınlanmış yazının adresi değişmez; eski bağlantılar kırılmasın." : "Boş bırakırsan başlıktan üretilir."}>
          {(p) => (
            <Input
              {...p}
              value={data.slug}
              placeholder={slug}
              readOnly={saved.everPublished}
              onChange={(e) => set("slug", e.currentTarget.value.toLowerCase())}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              className="h-11 font-mono text-base read-only:bg-muted"
            />
          )}
        </Field>
        <Field label="Konu" error={errors.topic}>
          {(p) => (
            <select {...p} value={data.topic} onChange={(e) => set("topic", e.currentTarget.value as BlogTopicSlug)} className={CONTROL_CLASS}>
              {BLOG_TOPICS.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <fieldset className="min-w-0">
          <legend className="text-[0.9375rem] font-medium">Kapak fotoğrafı</legend>
          <div className="mt-2 mb-2 grid max-h-60 grid-cols-4 gap-2 overflow-y-auto p-1">
            {covers.map((src) => (
              <label key={src} className="relative aspect-square cursor-pointer overflow-hidden rounded-xl has-focus-visible:ring-3 has-focus-visible:ring-ring">
                <input
                  type="radio"
                  name="kapak"
                  checked={data.cover === src}
                  onChange={() => set("cover", src)}
                  className="sr-only"
                  aria-label={src.startsWith("/") ? `Hazır görsel: ${src.split("/").pop()?.replace(".jpg", "")}` : "Yüklediğin fotoğraf"}
                />
                <Image src={blogImageUrl(src, mediaBase)} alt="" fill sizes="80px" className="object-cover" />
                {data.cover === src ? (
                  <span aria-hidden="true" className="absolute inset-0 grid place-items-center bg-primary/60 text-primary-foreground">
                    <Check className="size-6" strokeWidth={3} />
                  </span>
                ) : null}
              </label>
            ))}
          </div>
          <PhotoButton label="Kendi fotoğrafını yükle" busy={busy === "cover"} disabled={busy !== null} onPick={(f) => void addPhoto(f, "cover")} />
        </fieldset>
        <Field label="Fotoğrafta ne görünüyor?" error={errors.coverAlt} hint="Görmeyenler ve arama motoru bunu okur.">
          {(p) => <Input {...p} value={data.coverAlt} maxLength={160} onChange={(e) => set("coverAlt", e.currentTarget.value)} className="h-11 text-base" />}
        </Field>

        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 text-[0.9375rem] font-medium">Yazının altındaki kamp alanları</legend>
          <Field label="İl" error={errors.campProvince}>
            {(p) => (
              <select {...p} value={data.campProvince} onChange={(e) => set("campProvince", e.currentTarget.value)} className={CONTROL_CLASS}>
                <option value="">Bütün Türkiye</option>
                {provinces.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Özellik" error={errors.campFeature} hint="İkisi de boşsa yazının altında kamp alanı gösterilmez.">
            {(p) => (
              <select {...p} value={data.campFeature} onChange={(e) => set("campFeature", e.currentTarget.value as BlogPostInput["campFeature"])} className={CONTROL_CLASS}>
                <option value="">Fark etmez</option>
                {BLOG_FEATURES.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </fieldset>
      </aside>
    </div>
  )
}
