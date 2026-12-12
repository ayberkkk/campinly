/** Yalnızca içerik sütunu; kabuk ve kategori kanalları zaten çizilidir. */
export function ForumSkeleton({ header = true }: { header?: boolean }) {
  return (
    <div role="status" aria-label="Forum yükleniyor" className="animate-pulse motion-reduce:animate-none">
      {header ? <div className="mb-5 h-40 rounded-3xl bg-(--forum-ink)/85" /> : null}
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-32 rounded-2xl bg-card" />
        ))}
      </div>
    </div>
  )
}
