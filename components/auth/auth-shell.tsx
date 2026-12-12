import { Suspense } from "react"

export function AuthShell({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-[0_1px_2px_oklch(0.24_0.03_160/0.06),0_8px_24px_-12px_oklch(0.24_0.03_160/0.14)] sm:p-8 group-data-[split]/auth:rounded-none group-data-[split]/auth:border-0 group-data-[split]/auth:bg-transparent group-data-[split]/auth:p-0 group-data-[split]/auth:shadow-none">
      <h1 className="text-title font-bold text-balance text-primary">{title}</h1>
      {description ? <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{description}</p> : null}
      <div className="mt-6">{children}</div>
    </div>
  )
}

export function AuthFormSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-12 animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

/** searchParams / oturum okuyan kısımlar istek zamanında çözülür; başlık hemen görünsün diye ayrı Suspense. */
export function DeferredBody({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<AuthFormSkeleton />}>{children}</Suspense>
}
