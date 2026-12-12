import Link from "next/link"
import { Check, Eye } from "lucide-react"

import { getViewer } from "@/components/landing/community-actions"
import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"

type C = LandingContent["membership"]

/** Ziyaretçi: kayıt çağrısı; üye: hesabına git. Ziyaretçi görünümü aynı zamanda Suspense yedeğidir. */
export function MembershipActionsView({ c, member }: { c: C; member: boolean }) {
  const link = member ? c.memberCta : c.cta
  return (
    <Link
      href={link.href}
      className={buttonVariants({ size: "lg", variant: member ? "outline" : "default", className: "mt-8 w-full rounded-full sm:w-auto sm:px-7" })}
    >
      {link.label}
    </Link>
  )
}

export async function MembershipActions({ c }: { c: C }) {
  const viewer = await getViewer()
  return <MembershipActionsView c={c} member={Boolean(viewer)} />
}

/** Ücretsiz üyelik: solda büyük "0 ₺" ve çağrı, sağda üye olmadan / üyelikle yapılabilenler. */
export function MembershipSection({ c, actions }: { c: C; actions: React.ReactNode }) {
  return (
    <section aria-labelledby="uyelik-baslik" className="grid gap-x-14 gap-y-10 rounded-3xl bg-card px-6 py-9 md:px-10 md:py-12 lg:grid-cols-[1fr_1.15fr] lg:items-center">
      <div>
        <p className="font-display font-bold text-primary">
          <span className="block text-[clamp(4.5rem,2.8rem+6.8vw,8rem)] leading-[0.9] tracking-[-0.045em] tabular-nums">{c.price}</span>
          <span className="mt-3 inline-flex h-7 items-center rounded-full bg-ember px-3 font-sans text-sm font-semibold text-ember-foreground">{c.priceNote}</span>
        </p>
        <h2 id="uyelik-baslik" className="mt-6 max-w-[16ch] font-display text-[clamp(1.875rem,1.4rem+1.8vw,2.75rem)] leading-[1.08] font-bold tracking-[-0.02em]">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[44ch] text-lg text-pretty text-muted-foreground">{c.lead}</p>
        <ul className="mt-5 flex flex-col gap-2">
          {c.facts.map((f) => (
            <li key={f} className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" strokeWidth={2.5} />
              <span>{f}</span>
            </li>
          ))}
        </ul>
        {actions}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-muted p-5 md:p-6">
          <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Eye aria-hidden="true" className="size-5 text-muted-foreground" />
            {c.guest.title}
          </h3>
          <ul className="mt-4 flex flex-col gap-2.5 text-muted-foreground">
            {c.guest.items.map((it) => (
              <li key={it} className="flex items-start gap-2.5">
                <Check aria-hidden="true" className="mt-0.5 size-4.5 shrink-0" />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl bg-primary p-5 text-primary-foreground md:p-6">
          <h3 className="font-display text-lg font-semibold">{c.member.title}</h3>
          <ul className="mt-4 flex flex-col gap-2.5">
            {c.member.items.map((it) => (
              <li key={it} className="flex items-start gap-2.5">
                <Check aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-ember" strokeWidth={2.5} />
                <span>{it}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
