"use client"

import { useId } from "react"
import { toast } from "sonner"

import type { ActionState } from "@/lib/actions/types"
import { SUSPEND_DURATIONS, SUSPEND_DURATION_LABEL } from "@/lib/admin-labels"

export type ConfirmAction = (prev: ActionState, formData: FormData) => Promise<ActionState>

/** Yönetim formlarındaki yerel `<select>` ve süzgeçler için ortak denetim sınıfı. */
export const CONTROL_CLASS =
  "h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"

/** Çoklu değerli (dizi) alanlar tekrarlanan gizli girdi olarak gider. */
export function HiddenFields({ fields }: { fields: Record<string, string | string[]> }) {
  return Object.entries(fields).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={x} />))
}

/** Eylem sonrası odak (liste yenilenince odak kaybolmasın): sayaç/başlık öğesi `id="admin-focus"` taşır. */
export function focusAfterAction() {
  setTimeout(() => document.getElementById("admin-focus")?.focus(), 350)
}

export const ACTION_FAILED = "İşlem yapılamadı. Tekrar dene."

/**
 * Eylemi çalıştırır; toast burada (dönüşte) çıkar, bileşen unmount olsa da kaybolmaz. Sunucu hatası/ağ kopması toast'lanır.
 * `onBusyChange`: işlem sürerken ve bittikten sonra kısa süre true (liste kayınca yanlış tıklamayı önler).
 */
export async function runAction(action: ConfirmAction, prev: ActionState, fd: FormData, opts: { onBusyChange?: (b: boolean) => void; toastErrors?: boolean } = {}): Promise<ActionState> {
  opts.onBusyChange?.(true)
  try {
    const r = await action(prev, fd)
    if (r.ok) {
      if (r.message) toast.success(r.message)
      focusAfterAction()
    } else if (opts.toastErrors) {
      toast.error(r.message ?? Object.values(r.fieldErrors ?? {}).flat()[0] ?? ACTION_FAILED)
    }
    return r
  } catch {
    toast.error(ACTION_FAILED)
    return { ok: false, message: ACTION_FAILED }
  } finally {
    setTimeout(() => opts.onBusyChange?.(false), 1200)
  }
}

export function DurationSelect() {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-medium">
        Süre
      </label>
      <select id={id} name="duration" defaultValue="7d" className={CONTROL_CLASS}>
        {SUSPEND_DURATIONS.map((d) => (
          <option key={d} value={d}>
            {SUSPEND_DURATION_LABEL[d]}
          </option>
        ))}
      </select>
    </div>
  )
}
