"use client"

import { useSyncExternalStore } from "react"

import { formatDay, formatDayTime, formatRelative } from "@/components/forum/format"

const noop = () => () => {}

/**
 * Forum tarihi: yakın zamanda "3 gün önce", eskiyse mutlak tarih; mutlak değer her zaman `title`'da.
 * Sunucu (ve önbelleğe alınan sayfa) mutlak tarihi basar; bağlandıktan sonra göreli metne geçilir.
 * Böylece hidrasyon uyuşmazlığı ve bayat "dün" metni olmaz.
 */
export function RelativeTime({ iso, withTime = false, className }: { iso: string; withTime?: boolean; className?: string }) {
  const absolute = withTime ? formatDayTime(iso) : formatDay(iso)
  const text = useSyncExternalStore(
    noop,
    () => formatRelative(iso, Date.now()) ?? absolute,
    () => absolute
  )
  return (
    <time dateTime={iso} title={text === absolute ? undefined : absolute} className={className}>
      {text}
    </time>
  )
}
