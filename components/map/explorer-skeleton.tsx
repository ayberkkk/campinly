import { ContourLines } from "@/components/brand/contour"
import { CampCardSkeleton } from "@/components/campsite/camp-card"

/** Explorer ile aynı iskelet/ölçüler: yüklenirken yer değiştirme yok. */
export function ExplorerSkeleton() {
  return (
    <div
      role="status"
      aria-label="Harita yükleniyor"
      className="relative flex min-h-0 flex-1 flex-col max-md:mb-[calc(var(--tabbar-height)+env(safe-area-inset-bottom,0px))] lg:grid lg:grid-cols-[minmax(22rem,26rem)_minmax(0,1fr)]"
    >
      <div className="absolute inset-0 isolate overflow-hidden bg-secondary lg:relative lg:col-start-2 lg:row-start-1">
        <ContourLines className="absolute inset-0 -z-10 size-full" />
        <div className="absolute inset-x-0 top-0 flex flex-col gap-2 p-3 lg:p-4">
          <div className="flex max-w-xl gap-2">
            <div className="h-11 flex-1 rounded-xl border bg-card" />
            <div className="h-11 w-11 rounded-xl border bg-card sm:w-28" />
          </div>
          <div className="flex gap-2 overflow-hidden">
            <div className="h-10 w-44 shrink-0 rounded-full bg-ember/80" />
            <div className="h-10 w-24 shrink-0 rounded-full border bg-card" />
            <div className="h-10 w-28 shrink-0 rounded-full border bg-card" />
            <div className="h-10 w-28 shrink-0 rounded-full border bg-card" />
          </div>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex h-26 flex-col rounded-t-2xl border-t bg-background lg:relative lg:col-start-1 lg:row-start-1 lg:h-full lg:rounded-none lg:border-t-0 lg:border-r">
        <div className="mx-auto mt-3 h-1.5 w-11 rounded-full bg-input/70 lg:hidden" />
        <div className="flex items-center gap-2 px-4 pt-3 pb-2.5 lg:pt-4">
          <div className="h-5 w-32 rounded bg-muted" />
          <div className="ml-auto h-5 w-16 rounded bg-muted" />
        </div>
        <div className="hidden min-h-0 flex-1 flex-col gap-3 overflow-hidden px-4 pt-4 lg:flex">
          <CampCardSkeleton compact />
          <CampCardSkeleton compact />
          <CampCardSkeleton compact />
        </div>
      </div>
    </div>
  )
}
