"use client"

import { EyeOff } from "lucide-react"

import { ConfirmDialog } from "@/components/admin/confirm-dialog"
import { bulkHideMissingAction } from "@/lib/actions/admin"

/** "OSM'de kayıp" süzgecinde: bu sayfadaki yayındaki kayıp kampların hepsini gizler (en çok 50). */
export function BulkHideMissing({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null
  return (
    <ConfirmDialog
      triggerVariant="outline"
      trigger={<><EyeOff aria-hidden="true" />Bu sayfadaki {ids.length} kampı gizle</>}
      title={`${ids.length} kamp gizlensin mi?`}
      description="OSM'de artık bulunmayan bu kamp alanları harita, liste ve aramadan kalkacak; detay sayfaları 404 verecek. Sonradan tek tek yeniden yayınlayabilirsin."
      confirmLabel="Gizle"
      action={bulkHideMissingAction}
      fields={{ ids }}
    />
  )
}
