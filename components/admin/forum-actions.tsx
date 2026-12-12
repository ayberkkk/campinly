"use client"

import { useId } from "react"
import { FolderInput, Lock, LockOpen, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react"

import { ActionButton } from "@/components/admin/action-button"
import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { CONTROL_CLASS } from "@/components/admin/control-class"
import type { ConfirmAction } from "@/components/admin/form-bits"
import { deleteCategoryAction, moveTopicAction, saveCategoryAction } from "@/lib/actions/admin"
import { setTopicFlagAction } from "@/lib/actions/forum"
import { CATEGORY_DESCRIPTION_MAX, CATEGORY_NAME_MAX } from "@/lib/forum-limits"

const touch = "min-h-11 sm:min-h-9"
const label = "text-[0.9375rem] font-medium"

/** Forumdaki eylem sessizdir; panelde sonuç bildirimi gerekir. */
const flagAction: ConfirmAction = async (prev, fd) => {
  const res = await setTopicFlagAction(prev, fd)
  if (!res.ok) return res
  const on = fd.get("on") === "1"
  if (fd.get("flag") === "pinned") return { ...res, message: on ? "Konu sabitlendi." : "Sabitleme kaldırıldı." }
  return { ...res, message: on ? "Konu kilitlendi." : "Kilit açıldı." }
}

type TopicProps = {
  topic: { id: string; title: string; status: string; pinned: boolean; locked: boolean; category: string }
  categories: { slug: string; name: string }[]
}

/** Sabitle/kilitle yalnızca yayındaki konuda, taşıma silinmemiş konuda. */
export function TopicAdminActions({ topic, categories }: TopicProps) {
  const id = useId()
  const others = categories.filter((c) => c.slug !== topic.category)
  return (
    <>
      {topic.status === "PUBLISHED" ? (
        <>
          <ActionButton action={flagAction} fields={{ topicId: topic.id, flag: "pinned", on: topic.pinned ? "0" : "1" }} size="sm" className={touch}>
            {topic.pinned ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
            {topic.pinned ? "Sabitlemeyi kaldır" : "Sabitle"}
          </ActionButton>
          <ActionButton action={flagAction} fields={{ topicId: topic.id, flag: "locked", on: topic.locked ? "0" : "1" }} size="sm" className={touch}>
            {topic.locked ? <LockOpen aria-hidden="true" /> : <Lock aria-hidden="true" />}
            {topic.locked ? "Kilidi aç" : "Kilitle"}
          </ActionButton>
        </>
      ) : null}
      {topic.status !== "DELETED" && others.length > 0 ? (
        <ConfirmDialog
          triggerSize="sm"
          triggerClassName={touch}
          trigger={
            <>
              <FolderInput aria-hidden="true" />
              Taşı
            </>
          }
          title="Konu başka kategoriye taşınsın mı?"
          description={`“${topic.title}” yeni kategoride listelenir. Eski adresi yenisine yönlenir.`}
          confirmLabel="Taşı"
          action={moveTopicAction}
          fields={{ topicId: topic.id }}
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor={id} className={label}>
              Yeni kategori
            </label>
            <select id={id} name="categorySlug" required defaultValue="" className={CONTROL_CLASS}>
              <option value="" disabled>
                Seç…
              </option>
              {others.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </ConfirmDialog>
      ) : null}
    </>
  )
}

type Cat = { id: string; name: string; description: string; order: number; topicCount: number }

function CategoryFields({ c, nextOrder }: { c?: Cat; nextOrder?: number }) {
  const id = useId()
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-n`} className={label}>
          Ad
        </label>
        <input id={`${id}-n`} name="name" required minLength={3} maxLength={CATEGORY_NAME_MAX} defaultValue={c?.name} autoComplete="off" className={CONTROL_CLASS} />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-d`} className={label}>
          Açıklama
        </label>
        <input id={`${id}-d`} name="description" required minLength={10} maxLength={CATEGORY_DESCRIPTION_MAX} defaultValue={c?.description} autoComplete="off" aria-describedby={`${id}-dh`} className={CONTROL_CLASS} />
        <p id={`${id}-dh`} className="text-sm text-muted-foreground">
          Kategori sayfasında ve arama sonuçlarında görünür.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-o`} className={label}>
          Sıra
        </label>
        <input id={`${id}-o`} name="order" type="number" inputMode="numeric" required min={0} max={999} defaultValue={c?.order ?? nextOrder} className={CONTROL_CLASS} />
      </div>
    </>
  )
}

/** Alan hatalarını üstteki mesaja taşır (ConfirmDialog kendi alanları dışındaki hataları göstermez). */
const saveAction: ConfirmAction = async (prev, fd) => {
  const res = await saveCategoryAction(prev, fd)
  return res.ok || !res.fieldErrors ? res : { ...res, message: Object.values(res.fieldErrors).flat().join(" ") }
}

export function NewCategoryButton({ nextOrder }: { nextOrder: number }) {
  return (
    <ConfirmDialog
      triggerVariant="default"
      trigger={
        <>
          <Plus aria-hidden="true" />
          Yeni kategori
        </>
      }
      title="Yeni kategori"
      description="Adres addan üretilir ve sonradan değişmez."
      confirmLabel="Kategoriyi aç"
      action={saveAction}
    >
      <CategoryFields nextOrder={nextOrder} />
    </ConfirmDialog>
  )
}

export function CategoryActions({ c }: { c: Cat }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmDialog
        triggerSize="sm"
        triggerClassName={touch}
        trigger={
          <>
            <Pencil aria-hidden="true" />
            Düzenle<span className="sr-only">: {c.name}</span>
          </>
        }
        title={`${c.name} kategorisini düzenle`}
        description="Ad değişse de adres aynı kalır; bağlantılar kırılmaz."
        confirmLabel="Kaydet"
        action={saveAction}
        fields={{ id: c.id }}
      >
        <CategoryFields c={c} />
      </ConfirmDialog>
      {c.topicCount === 0 ? (
        <ConfirmDialog
          triggerVariant="destructive"
          triggerSize="sm"
          triggerClassName={touch}
          trigger={
            <>
              <Trash2 aria-hidden="true" />
              Sil<span className="sr-only">: {c.name}</span>
            </>
          }
          title={`${c.name} silinsin mi?`}
          description="Kategori forumdan ve menülerden kalkar."
          confirmLabel="Sil"
          destructive
          irreversible
          action={deleteCategoryAction}
          fields={{ id: c.id }}
        />
      ) : null}
    </div>
  )
}
