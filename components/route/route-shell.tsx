"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"

/** "route": il/genişlik değişti (iskelet gösterilir); "filter": yalnızca süzgeç (sonuçlar soluklaşır). */
type Kind = "route" | "filter"
type Nav = { pending: Kind | null; navigate: (href: string, kind: Kind) => void }

const NavContext = createContext<Nav>({ pending: null, navigate: () => {} })
const ActiveContext = createContext<[string | null, (slug: string | null) => void]>([null, () => {}])

export const useRouteNav = () => useContext(NavContext)
/** Listede üzerinde/odakta olunan kamp = haritada vurgulanan pin (slug). */
export const useActiveCamp = () => useContext(ActiveContext)

export const scrollBehavior = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth")

/** Başlık/iskelet ekranın üst yarısında değilse oraya kaydır. */
function scrollIfAway(el: Element) {
  const { top } = el.getBoundingClientRect()
  if (top < 80 || top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: scrollBehavior(), block: "start" })
}

/** Rota ekranının ortak durumu: tam sayfa yenilemeden gezinme, bekleme durumu, kart-pin vurgusu, sonuç duyurusu. */
export function RouteShell({ announcement, children }: { announcement: string; children: React.ReactNode }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [kind, setKind] = useState<Kind>("route")
  const [active, setActive] = useState<string | null>(null)
  const scrollAfter = useRef(false)

  const navigate = useCallback(
    (href: string, next: Kind) => {
      setKind(next)
      setActive(null)
      scrollAfter.current = next === "route"
      startTransition(() => {
        if (next === "filter") router.replace(href, { scroll: false })
        else router.push(href, { scroll: false })
      })
    },
    [router]
  )

  // Yeni rota gelince sonuç başlığı ekranda değilse oraya kaydır. Tıklanan öğe gizlendiyse (öneri) odak başlığa geçer.
  useEffect(() => {
    if (isPending || !scrollAfter.current) return
    scrollAfter.current = false
    const el = document.getElementById("rota-sonuc") ?? document.getElementById("rota-hata")
    if (!el) return
    scrollIfAway(el)
    const focused = document.activeElement
    // Dar ekranda kapanan formdaki düğme de "gizlenen öğe"dir
    if (focused === document.body || (focused && !focused.getClientRects().length)) el.focus({ preventScroll: true })
  }, [isPending])

  const nav = useMemo<Nav>(() => ({ pending: isPending ? kind : null, navigate }), [isPending, kind, navigate])
  const activeValue = useMemo(() => [active, setActive] as [string | null, typeof setActive], [active])

  return (
    <NavContext value={nav}>
      <ActiveContext value={activeValue}>
        <p role="status" className="sr-only">
          {isPending ? "Sonuçlar yükleniyor" : announcement}
        </p>
        {children}
      </ActiveContext>
    </NavContext>
  )
}

/** Yeni rota yüklenirken sonuçların yerine iskelet. Süzgeç değişiminde içerik yerinde kalır (odak kaybolmaz). */
export function RoutePending({ children }: { children: React.ReactNode }) {
  const { pending } = useRouteNav()
  const ref = useRef<HTMLDivElement>(null)
  // Alttaki öneriden gelince sayfa kısalıp alt bilgide kalmasın
  useEffect(() => {
    if (pending === "route" && ref.current) scrollIfAway(ref.current)
  }, [pending])
  return (
    <div ref={ref} aria-busy={pending !== null || undefined} className="scroll-mt-20">
      {pending === "route" ? <RouteSkeleton /> : null}
      <div hidden={pending === "route"}>{children}</div>
    </div>
  )
}

function RouteSkeleton() {
  const block = "animate-pulse rounded-2xl bg-muted"
  return (
    <div aria-hidden="true" className="mt-8">
      <div className={`${block} h-9 w-64 max-w-full`} />
      <div className={`${block} mt-3 h-5 w-80 max-w-full`} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <div className="grid content-start gap-4 sm:grid-cols-2 max-lg:order-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${block} h-36`} />
          ))}
        </div>
        <div className={`${block} h-14 lg:h-[30rem]`} />
      </div>
    </div>
  )
}
