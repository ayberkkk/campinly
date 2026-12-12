/** Boş liste notu: çerçevesiz, sola yaslı kısa metin ve (varsa) sıradaki adım. */
export function EmptyNote({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="max-w-prose">
      <p className="font-display text-xl font-semibold">{title}</p>
      <p className="mt-1.5 text-muted-foreground">{children}</p>
      {action ? <div className="mt-5 flex flex-wrap gap-3">{action}</div> : null}
    </div>
  )
}
