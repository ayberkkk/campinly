"use client"

import { useEffect, useState, type ReactNode } from "react"

export function ScrollHeader({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }

    handleScroll() // sayfa ortasında yenilenince de doğru başlasın
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <header
      data-scrolled={scrolled}
      className="pointer-events-none sticky top-0 z-40 px-3 pt-[calc(env(safe-area-inset-top,0px)+0.5rem)] pb-2 *:pointer-events-auto"
    >
      {children}
    </header>
  )
}
