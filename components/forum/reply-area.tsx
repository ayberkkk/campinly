import Link from "next/link"

import { Notice } from "@/components/auth/form-parts"
import { buttonVariants } from "@/components/ui/button"
import { ReplyForm } from "@/components/forum/reply-form"
import { getForumViewer } from "@/components/forum/viewer"
import { can } from "@/lib/authz"

/** Yanıt alanı: giriş yoksa davet, kilitliyse bilgi, yetki yoksa açıklama, aksi hâlde form. */
export async function ReplyArea({ topicId, locked, base, totalPosts }: { topicId: string; locked: boolean; base: string; totalPosts: number }) {
  const viewer = await getForumViewer()
  if (!viewer) {
    return (
      <div className="rounded-2xl bg-card p-5 sm:p-6">
        <p className="font-display text-lg font-semibold">Sohbete katıl</p>
        <p className="mt-1 text-muted-foreground">Yanıt yazmak için giriş yapman gerekiyor.</p>
        <Link
          href={`/giris?callbackUrl=${encodeURIComponent(base)}`}
          className={buttonVariants({ size: "lg", className: "mt-3 rounded-full" })}
        >
          Giriş yap
        </Link>
      </div>
    )
  }
  if (!can(viewer, "forum.post.create", { topicLocked: locked })) {
    return locked ? (
      <Notice>Bu konu kilitli; yeni yanıt yazılamıyor.</Notice>
    ) : (
      <Notice tone="error">Şu an yanıt yazamıyorsun. Yanıt yazmak için e-postanı doğrulamış, güncel onaylarını vermiş ve hesabının askıda olmaması gerekiyor.</Notice>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      {locked ? <Notice>Bu konu kilitli; yalnızca moderatörler yanıt yazabilir.</Notice> : null}
      <ReplyForm topicId={topicId} totalPosts={totalPosts} />
    </div>
  )
}
