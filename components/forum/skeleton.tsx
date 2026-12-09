import { Skeleton } from "@/components/ui/skeleton"

export function ForumSkeleton() {
  return (
    <div role="status" aria-label="Forum yükleniyor" className="px-safe mx-auto w-full max-w-6xl py-6 md:py-10">
      <div className="max-w-3xl">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="mt-3 h-5 w-72 max-w-full" />
      <div className="mt-6 flex flex-col gap-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
      </div>
    </div>
  )
}
