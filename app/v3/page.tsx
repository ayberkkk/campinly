import Image from "next/image"
import { Compass } from "lucide-react"
import { Suspense } from "react"
import { Regions } from "./regions"
import { Planner } from "./planner"
import { CampAtlas, Suggestions, Guide, Shortcuts } from "./sections"
import "./atlas.css"

export const metadata = {
  title: "Kamp keşfi · V3",
  robots: { index: false },
}

export default function DiscoverPage() {
  return (
    <div className="atlas">
      <section className="panorama">
        <Image src="/foto/atlas-v3.webp" alt="" fill preload sizes="100vw" className="object-cover" />
        <div className="inside">
          <p className="flex items-center gap-2 font-semibold"><Compass size={22} /> Türkiye kamp rehberi</p>
          <h1>Bu hafta sonu<br /><span>nereye?
            <svg viewBox="0 0 340 22" aria-hidden="true">
              <path fill="currentColor" d="M2 18Q108 -10 334 8L338 12L305 11L324 15Q153 5 7 22Z" />
            </svg>
          </span></h1>
        </div>
      </section>
      <div className="inside">
        <Planner />
        <Shortcuts />
        <Regions />
      </div>
      <Suspense fallback={null}><CampAtlas /></Suspense>
      <Suspense fallback={null}><Suggestions /></Suspense>
      <Suspense fallback={null}><Guide /></Suspense>
    </div>
  )
}

