"use client"

import { useRouter } from "next/navigation"

import { CampsiteSearch } from "@/components/map/campsite-search"

/** Kahraman arama kutusu: başlıktaki aramayla aynı bileşen ve aynı yönlendirme, büyük boy. */
export function HeroSearch({ label, placeholder }: { label: string; placeholder: string }) {
  const router = useRouter()
  return (
    <CampsiteSearch
      className="w-full max-w-xl"
      label={label}
      placeholder={placeholder}
      inputClassName="h-14 rounded-xl border-transparent pl-11 text-base shadow-[0_14px_32px_-14px_oklch(0.1_0.03_160/0.7)]"
      onPickCamp={(c) => router.push(`/kamp/${c.slug}`)}
      onSubmit={(q) => router.push(`/kamp-alanlari?q=${encodeURIComponent(q)}`)}
    />
  )
}
