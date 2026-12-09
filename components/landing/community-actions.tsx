import Link from "next/link"
import { connection } from "next/server"
import { cache } from "react"

import { auth } from "@/auth"
import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"
import { toAuthzUser } from "@/lib/auth/session-user"

/** İstek başına bir kez: oturum. Açılış sayfası önbellekli kalır; bu parça Suspense içinde akar. */
const getViewer = cache(async () => {
  await connection()
  return toAuthzUser((await auth())?.user)
})

/** Üye: forum + favoriler; ziyaretçi: kayıt. Ziyaretçi görünümü aynı zamanda Suspense yedeğidir. */
export function CommunityActionsView({ c, member }: { c: LandingContent["community"]; member: boolean }) {
  return (
    <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
      {member ? (
        <>
          <Link href={c.memberCta.href} className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
            {c.memberCta.label}
          </Link>
          <Link href={c.memberSecondary.href} className={buttonVariants({ size: "lg", variant: "outline", className: "w-full sm:w-auto" })}>
            {c.memberSecondary.label}
          </Link>
        </>
      ) : (
        <Link href={c.cta.href} className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
          {c.cta.label}
        </Link>
      )}
    </div>
  )
}

export async function CommunityActions({ c }: { c: LandingContent["community"] }) {
  const viewer = await getViewer()
  return <CommunityActionsView c={c} member={Boolean(viewer)} />
}
