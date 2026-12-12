"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { ArrowDown, ArrowUp, ExternalLink, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { RelativeTime } from "@/components/forum/relative-time"
import { saveLandingContentAction, type SaveLandingState } from "@/lib/actions/admin"
import { FAQ_A_MAX, FAQ_GROUP, FAQ_MAX_ITEMS, FAQ_Q_MAX, LANDING_FIELDS, LANDING_GROUPS, type FaqItem, type LandingErrors, type LandingField } from "@/lib/content/landing-fields"
import type { LandingEditorData } from "@/lib/services/site-content"
import { cn } from "@/lib/utils"

type Row = FaqItem & { id: number }

const groupId = (g: string) => `grup-${LANDING_GROUPS.indexOf(g as (typeof LANDING_GROUPS)[number])}`
const fieldId = (key: string) => `alan-${key.replaceAll(".", "-")}`
const FAQ_SECTION = "sss"

const omit = (o: LandingErrors, keys: string[]): LandingErrors => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))

let rowSeq = 0
const toRows = (faq: FaqItem[]): Row[] => faq.map((x) => ({ ...x, id: ++rowSeq }))
const plainFaq = (rows: Row[]): FaqItem[] => rows.map(({ q, a }) => ({ q, a }))
const sameFaq = (a: FaqItem[], b: FaqItem[]) => a.length === b.length && a.every((x, i) => x.q === b[i].q && x.a === b[i].a)

/**
 * Açılış sayfası metin düzenleyicisi (cross-brow CMS örüntüsü): solda bölüm gezintisi, sağda bölüm kartları, altta yapışkan
 * kayıt çubuğu. Kaydedilmemiş değişiklik varken sayfadan çıkışta uyarır; Ctrl/⌘+S kaydeder.
 */
export function LandingEditor({ data }: { data: LandingEditorData }) {
  const [values, setValues] = useState<Record<string, string>>(data.values)
  const [rows, setRows] = useState<Row[]>(() => toRows(data.faq))
  const [saved, setSaved] = useState({ values: data.values, faq: data.faq, updatedAt: data.updatedAt })
  const [errors, setErrors] = useState<LandingErrors>({})
  const [current, setCurrent] = useState(() => `#${groupId(LANDING_GROUPS.find((g) => g !== FAQ_GROUP) ?? "")}`)
  const [conflict, setConflict] = useState(false)
  const [pending, startTransition] = useTransition()
  const leavingRef = useRef(false)
  /** Aynı anda ikinci kayıt isteği (çift tıklama, basılı tutulan Ctrl+S) eski sürümle gidip sahte çakışma üretmesin. */
  const inFlightRef = useRef(false)

  const changedKeys = useMemo(() => LANDING_FIELDS.filter((f) => values[f.key] !== saved.values[f.key]).map((f) => f.key), [values, saved])
  const faqDirty = !sameFaq(plainFaq(rows), saved.faq)
  const dirtyCount = changedKeys.length + (faqDirty ? 1 : 0)
  const dirty = dirtyCount > 0

  // Kaydedilmemiş değişiklikle çıkış: sekme kapatma/yenileme ve site içi bağlantılar.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leavingRef.current) return
      e.preventDefault()
      e.returnValue = ""
    }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      // Not: tarayıcının geri/ileri düğmesi (popstate) bu korumanın dışında kalır.
      if (!a || a.target === "_blank" || a.hasAttribute("download") || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const url = new URL(a.href, location.href)
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash)) return
      if (!window.confirm("Kaydedilmemiş değişiklikler var. Sayfadan çıkarsan kaybolacak. Çıkılsın mı?")) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      document.removeEventListener("click", onClick, true)
    }
  }, [dirty])

  const setValue = (key: string, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }))
    if (errors[key]) setErrors((prev) => omit(prev, [key]))
  }

  const setRow = (id: number, patch: Partial<FaqItem>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)))
    // SSS sırası değişince hata anahtarları (faq.<i>) kayar; düzenlenen satırın hatası temizlenir.
    const i = rows.findIndex((r) => r.id === id)
    if (i >= 0) setErrors((prev) => omit(prev, [`faq.${i}.q`, `faq.${i}.a`]))
  }

  const clearFaqErrors = () => setErrors((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !k.startsWith("faq"))))

  const moveRow = (index: number, dir: -1 | 1) => {
    const target = index + dir
    if (target < 0 || target >= rows.length) return
    setRows((prev) => {
      const next = [...prev]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
    clearFaqErrors()
    requestAnimationFrame(() => {
      // Satır en üste/alta geldiyse aynı yöndeki düğme devre dışıdır: karşı yöndekine, o da yoksa soruya odaklan.
      const same = document.getElementById(`sss-${target}-tasi-${dir < 0 ? "yukari" : "asagi"}`) as HTMLButtonElement | null
      const other = document.getElementById(`sss-${target}-tasi-${dir < 0 ? "asagi" : "yukari"}`) as HTMLButtonElement | null
      const el = same && !same.disabled ? same : other && !other.disabled ? other : document.getElementById(`sss-${target}-soru`)
      el?.focus()
    })
  }

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index))
    clearFaqErrors()
    requestAnimationFrame(() => document.getElementById(rows.length > 1 ? `sss-${Math.max(0, index - 1)}-soru` : "sss-ekle")?.focus())
  }

  const addRow = () => {
    if (rows.length >= FAQ_MAX_ITEMS) return
    setRows((prev) => [...prev, { id: ++rowSeq, q: "", a: "" }])
    requestAnimationFrame(() => document.getElementById(`sss-${rows.length}-soru`)?.focus())
  }

  const revert = () => {
    setValues(saved.values)
    setRows(toRows(saved.faq))
    setErrors({})
  }

  const save = useCallback(() => {
    if (inFlightRef.current || conflict) return
    inFlightRef.current = true
    const fd = new FormData()
    fd.set("payload", JSON.stringify({ values, faq: plainFaq(rows), baseUpdatedAt: saved.updatedAt }))
    startTransition(async () => {
      let res: SaveLandingState
      try {
        res = await saveLandingContentAction({}, fd)
      } catch {
        toast.error("Kaydedilemedi. Bağlantını kontrol edip tekrar dene.")
        return
      } finally {
        inFlightRef.current = false
      }
      if (res.ok && res.content) {
        setSaved({ values: res.content.values, faq: res.content.faq, updatedAt: res.updatedAt ?? null })
        setValues(res.content.values)
        setRows(toRows(res.content.faq))
        setErrors({})
        toast.success(res.message ?? "Kaydedildi.")
        return
      }
      if (res.conflict) setConflict(true)
      if (res.errors) {
        setErrors(res.errors)
        const first = Object.keys(res.errors)[0]
        const target = first === "faq" ? "sss-ekle" : first.startsWith("faq.") ? `sss-${first.split(".")[1]}-${first.endsWith(".q") ? "soru" : "cevap"}` : fieldId(first)
        requestAnimationFrame(() => {
          const el = document.getElementById(target)
          el?.scrollIntoView({ block: "center", behavior: "smooth" })
          el?.focus({ preventScroll: true })
        })
      }
      toast.error(res.message ?? "Kaydedilemedi.")
    })
  }, [conflict, values, rows, saved.updatedAt])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault()
        if (dirty && !e.repeat) save()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dirty, save])

  const fieldEditor = (f: LandingField) => (
    <FieldEditor
      key={f.key}
      field={f}
      value={values[f.key] ?? ""}
      defaultText={data.defaults[f.key] ?? ""}
      changed={values[f.key] !== saved.values[f.key]}
      error={errors[f.key]}
      readOnly={pending}
      onChange={(v) => setValue(f.key, v)}
    />
  )
  const faqFields = LANDING_FIELDS.filter((f) => f.group === FAQ_GROUP)
  const groups = LANDING_GROUPS.filter((g) => g !== FAQ_GROUP).map((g) => {
    const fields = LANDING_FIELDS.filter((f) => f.group === g)
    return { name: g, fields, changed: fields.some((f) => changedKeys.includes(f.key)), errors: fields.filter((f) => errors[f.key]).length }
  })
  const faqErrors = Object.keys(errors).filter((k) => k.startsWith("faq")).length
  const faqHeaderChanged = faqFields.some((f) => changedKeys.includes(f.key))

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-28 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-8">
      <nav aria-label="İçerik bölümleri" className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <ul className="flex gap-1 overflow-x-auto overscroll-x-contain pb-1 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] lg:flex-col lg:overflow-visible lg:pb-0 lg:[mask-image:none]">
          {groups.map((g) => (
            <li key={g.name} className="shrink-0">
              <NavLink href={`#${groupId(g.name)}`} current={current === `#${groupId(g.name)}`} onSelect={setCurrent} label={g.name} changed={g.changed} errors={g.errors} />
            </li>
          ))}
          <li className="shrink-0">
            <NavLink href={`#${FAQ_SECTION}`} current={current === `#${FAQ_SECTION}`} onSelect={setCurrent} label="Sık sorulanlar" changed={faqDirty || faqHeaderChanged} errors={faqErrors} />
          </li>
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-6">
        {conflict ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="max-w-prose">
              <strong className="font-semibold">Sen düzenlerken başka bir yönetici metinleri kaydetti.</strong> Üzerine yazmamak için kayıt kapatıldı. Değişikliklerini bir yere kopyala, sonra sayfayı yenile.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                leavingRef.current = true
                location.reload()
              }}
            >
              Sayfayı yenile
            </Button>
          </div>
        ) : null}

        {groups.map((g) => (
          <section key={g.name} id={groupId(g.name)} aria-labelledby={`${groupId(g.name)}-baslik`} className="scroll-mt-20 rounded-xl border bg-card">
            <h2 id={`${groupId(g.name)}-baslik`} className="border-b px-5 py-3.5 font-display text-lg font-semibold">
              {g.name}
            </h2>
            <div className="flex flex-col gap-5 p-5">
              {g.fields.map(fieldEditor)}
            </div>
          </section>
        ))}

        <section id={FAQ_SECTION} aria-labelledby="sss-baslik" className="scroll-mt-20 rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
            <div>
              <h2 id="sss-baslik" className="font-display text-lg font-semibold">
                Sık sorulanlar
              </h2>
              <p className="text-sm text-muted-foreground">
                {rows.length} / {FAQ_MAX_ITEMS} soru. Liste boşsa bölüm ana sayfada görünmez.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!sameFaq(plainFaq(rows), data.defaultFaq) ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="max-sm:min-h-11"
                  onClick={() => {
                    setRows(toRows(data.defaultFaq))
                    clearFaqErrors()
                  }}
                >
                  <RotateCcw aria-hidden="true" />
                  Varsayılan sorular
                </Button>
              ) : null}
              <Button id="sss-ekle" type="button" variant="outline" size="sm" className="max-sm:min-h-11" onClick={addRow} disabled={pending || rows.length >= FAQ_MAX_ITEMS}>
                <Plus aria-hidden="true" />
                Soru ekle
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-5 border-b p-5">{faqFields.map(fieldEditor)}</div>
          {errors.faq ? (
            <p role="alert" className="px-5 pt-4 text-sm font-medium text-destructive">
              {errors.faq}
            </p>
          ) : null}
          {rows.length ? (
            <ol className="divide-y">
              {rows.map((r, i) => (
                <li key={r.id} className="flex flex-col gap-3 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-muted-foreground">Soru {i + 1}</span>
                    <div className="flex gap-1">
                      <Button id={`sss-${i}-tasi-yukari`} type="button" variant="ghost" size="icon-sm" className="max-sm:size-11" onClick={() => moveRow(i, -1)} disabled={pending || i === 0} aria-label={`Soru ${i + 1}: yukarı taşı`}>
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button id={`sss-${i}-tasi-asagi`} type="button" variant="ghost" size="icon-sm" className="max-sm:size-11" onClick={() => moveRow(i, 1)} disabled={pending || i === rows.length - 1} aria-label={`Soru ${i + 1}: aşağı taşı`}>
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" onClick={() => removeRow(i)} disabled={pending} aria-label={`Soru ${i + 1}: sil`} className="max-sm:size-11 text-destructive hover:text-destructive">
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                  <TextControl id={`sss-${i}-soru`} label="Soru" value={r.q} max={FAQ_Q_MAX} error={errors[`faq.${i}.q`]} readOnly={pending} onChange={(q) => setRow(r.id, { q })} />
                  <TextControl id={`sss-${i}-cevap`} label="Cevap" value={r.a} max={FAQ_A_MAX} multiline error={errors[`faq.${i}.a`]} readOnly={pending} onChange={(a) => setRow(r.id, { a })} />
                </li>
              ))}
            </ol>
          ) : (
            <p className="p-5 text-sm text-muted-foreground">Soru yok. Kaydedersen ana sayfadaki &ldquo;Sık sorulanlar&rdquo; bölümü gizlenir.</p>
          )}
        </section>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:left-64">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <span className="sr-only" aria-live="polite">
            {pending ? "Kaydediliyor" : dirty ? "Kaydedilmemiş değişiklik var" : "Kaydedildi"}
          </span>
          <p className="text-sm">
            {dirty ? (
              <strong className="font-semibold text-foreground">{dirtyCount === 1 ? "1 kaydedilmemiş değişiklik" : `${dirtyCount} kaydedilmemiş değişiklik`}</strong>
            ) : saved.updatedAt ? (
              <span className="text-muted-foreground">
                Kaydedildi · <RelativeTime iso={saved.updatedAt} withTime />
                {data.updatedBy && saved.updatedAt === data.updatedAt ? ` · ${data.updatedBy.displayName}` : null}
              </span>
            ) : (
              <span className="text-muted-foreground">Varsayılan metinler kullanılıyor.</span>
            )}
          </p>
          <div className="flex items-center gap-2">
            <a href="/" target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Ana sayfa
              <ExternalLink aria-hidden="true" className="size-3.5" />
              <span className="sr-only">(yeni sekmede açılır)</span>
            </a>
            <Button type="button" variant="ghost" onClick={revert} disabled={!dirty || pending}>
              Vazgeç
            </Button>
            <Button type="button" onClick={save} disabled={!dirty || pending || conflict} aria-keyshortcuts="Control+S Meta+S">
              {pending ? <Loader2 aria-hidden="true" className="animate-spin" /> : null}
              {pending ? "Kaydediliyor…" : "Kaydet"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function NavLink({ href, label, changed, errors, current, onSelect }: { href: string; label: string; changed: boolean; errors: number; current: boolean; onSelect: (href: string) => void }) {
  return (
    <a
      href={href}
      onClick={() => onSelect(href)}
      aria-current={current ? "location" : undefined}
      className={cn(
        "flex min-h-11 items-center justify-between gap-2 rounded-md px-3 text-sm whitespace-nowrap outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
        current ? "bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <span>{label}</span>
      {errors ? (
        <span className="rounded-full bg-destructive px-1.5 text-xs leading-5 font-semibold text-white tabular-nums">
          {errors}
          <span className="sr-only"> hata</span>
        </span>
      ) : changed ? (
        <span className="size-2 rounded-full bg-ember" title="Kaydedilmemiş değişiklik">
          <span className="sr-only">kaydedilmemiş değişiklik</span>
        </span>
      ) : null}
    </a>
  )
}

function FieldEditor({ field, value, defaultText, changed, error, readOnly, onChange }: { field: LandingField; value: string; defaultText: string; changed: boolean; error?: string; readOnly?: boolean; onChange: (v: string) => void }) {
  const custom = value !== defaultText
  return (
    <TextControl
      id={fieldId(field.key)}
      label={field.label}
      value={value}
      max={field.max}
      multiline={field.multiline}
      error={error}
      readOnly={readOnly}
      onChange={onChange}
      badge={changed ? "Değişti" : custom ? "Özelleştirildi" : null}
      action={
        custom ? (
          <button type="button" disabled={readOnly} onClick={() => onChange(defaultText)} className="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            <RotateCcw aria-hidden="true" className="size-3" />
            Varsayılana dön<span className="sr-only">: {field.label}</span>
          </button>
        ) : null
      }
    />
  )
}

function TextControl({
  id,
  label,
  value,
  max,
  multiline,
  error,
  readOnly,
  onChange,
  badge,
  action,
}: {
  id: string
  label: string
  value: string
  max: number
  multiline?: boolean
  error?: string
  readOnly?: boolean
  onChange: (v: string) => void
  badge?: string | null
  action?: React.ReactNode
}) {
  const over = value.length > max
  const describedBy = [error ? `${id}-hata` : null, `${id}-sayac`].filter(Boolean).join(" ")
  const common = {
    id,
    value,
    readOnly,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value),
    "aria-invalid": error || over ? true : undefined,
    "aria-describedby": describedBy,
  }
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label htmlFor={id} className="flex items-center gap-2 text-[0.9375rem] font-medium">
          {label}
          {badge ? <span className={cn("rounded-full px-2 text-xs leading-5 font-medium", badge === "Değişti" ? "bg-ember/20 text-foreground" : "bg-muted text-muted-foreground")}>{badge}</span> : null}
        </label>
        {action}
      </div>
      {multiline ? <Textarea {...common} rows={value.length > 220 ? 5 : 3} className="min-h-20 text-base md:text-sm" /> : <Input {...common} className="text-base md:text-sm" />}
      <div className="flex justify-between gap-3 text-sm">
        {error ? (
          <p id={`${id}-hata`} className="font-medium text-destructive">
            {error}
          </p>
        ) : (
          <span />
        )}
        <span id={`${id}-sayac`} className={cn("shrink-0 tabular-nums", over ? "font-semibold text-destructive" : "text-muted-foreground")}>
          <span className="sr-only">Karakter: </span>
          {value.length}/{max}
        </span>
      </div>
    </div>
  )
}
