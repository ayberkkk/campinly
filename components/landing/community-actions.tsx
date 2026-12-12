import Link from "next/link"
import { connection } from "next/server"
import { cache } from "react"

import { auth } from "@/auth"
import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"
import { toAuthzUser } from "@/lib/auth/session-user"

/** İstek başına bir kez: oturum. Açılış sayfası önbellekli kalır; bu parça Suspense içinde akar. */
export const getViewer = cache(async () => {
  await connection()
  return toAuthzUser((await auth())?.user)
})

/** Üye: forum + favoriler; ziyaretçi: kayıt. Ziyaretçi görünümü aynı zamanda Suspense yedeğidir. */
export function CommunityActionsView({ c, member }: { c: LandingContent["community"]; member: boolean }) {
  return (
    <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
      {member ? (
        <>
          <Link href={c.memberCta.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full rounded-full sm:w-auto sm:px-7" })}>
            {c.memberCta.label}
          </Link>
          <Link href={c.memberSecondary.href} className={buttonVariants({ size: "lg", variant: "outline", className: "w-full rounded-full border-transparent bg-white/15 text-white hover:bg-white hover:text-foreground sm:w-auto" })}>
            {c.memberSecondary.label}
          </Link>
        </>
      ) : (
        <>
          <Link href={c.cta.href} className={buttonVariants({ size: "lg", variant: "ember", className: "w-full rounded-full sm:w-auto sm:px-7" })}>
            {c.cta.label}
          </Link>
          <p className="max-w-[34ch] text-[0.9375rem] leading-snug text-primary-foreground/85">{c.ctaNote}</p>
        </>
      )}
    </div>
  )
}

export async function CommunityActions({ c }: { c: LandingContent["community"] }) {
  const viewer = await getViewer()
  return <CommunityActionsView c={c} member={Boolean(viewer)} />
}
