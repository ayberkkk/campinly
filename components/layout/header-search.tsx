"use client"

import { useRouter } from "next/navigation"

import { CampsiteSearch } from "@/components/map/campsite-search"

/** Başlık araması: öneriden kampa git, Enter ile liste sayfasında ara. */
export function HeaderSearch() {
  const router = useRouter()
  return (
    <CampsiteSearch
      className="w-full"
      inputClassName="h-11 md:h-10 rounded-lg shadow-none"
      onPickCamp={(c) => router.push(`/kamp/${c.slug}`)}
      onSubmit={(q) => router.push(`/kamp-alanlari?q=${encodeURIComponent(q)}`)}
    />
  )
}
