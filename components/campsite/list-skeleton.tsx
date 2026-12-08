import { CampCardSkeleton } from "@/components/campsite/camp-card"
import { Skeleton } from "@/components/ui/skeleton"

/** /kamp-alanlari yüklenirken: başlık + araç çubuğu + 6 kart; gerçek içerikle aynı ölçüler. */
export function ListSkeleton() {
  return (
    <div role="status" aria-label="Kamp alanları yükleniyor" className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <Skeleton className="h-10 w-2/3 max-w-md" />
      <Skeleton className="mt-3 h-5 w-48" />
      <div className="mt-6 flex gap-2">
        <Skeleton className="h-11 w-36 rounded-xl" />
        <Skeleton className="h-11 w-44 rounded-xl" />
      </div>
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i}>
            <CampCardSkeleton />
          </li>
        ))}
      </ul>
    </div>
  )
}
