import Image from "next/image"

export function ForumEmpty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed bg-card px-6 py-10 text-center">
      <Image src="/cizim/bos-forum.png" alt="" width={160} height={160} className="mx-auto mb-3 size-32 sm:size-40" />
      <p className="font-display text-xl font-semibold">{title}</p>
      {children ? <div className="mx-auto mt-2 max-w-[48ch] text-muted-foreground">{children}</div> : null}
    </div>
  )
}
