"use client"

import { useState } from "react"
import { ChevronDown, Map, MapPin, Search, SlidersHorizontal, Tent } from "lucide-react"
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { AMENITIES, serializeCampsiteFilters, type Amenity } from "@/lib/services/campsite-filters"
import { AMENITY_META } from "@/lib/ui/campsite-format"

export function Planner() {
  const [amenities, setAmenities] = useState<Amenity[]>([])
  const [free, setFree] = useState(false)
  const [kind, setKind] = useState("")
  const count = amenities.length + Number(free)
  const params = serializeCampsiteFilters({ amenities, fee: free ? "free" : undefined, tents: kind === "tent", caravans: kind === "caravan" })

  return (
    <form role="search" action="/kamp-alanlari" className="planner">
      {Array.from(params, ([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
      <label className="field">
        <MapPin />
        <span>Konum<input name="q" type="search" placeholder="İl veya kamp adı" /></span>
      </label>
      <label className="field">
        <Tent />
        <span>Konaklama<select value={kind} onChange={e => setKind(e.target.value)}>
          <option value="">Tümü</option>
          <option value="tent">Çadır</option>
          <option value="caravan">Karavan</option>
        </select></span>
        <ChevronDown />
      </label>
      <Dialog>
        <DialogTrigger className="field">
          <SlidersHorizontal />
          <span>Filtreler<small>{count ? `${count} seçim` : "Tercih ekle"}</small></span>
          <ChevronDown />
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-auto rounded-3xl p-6">
          <DialogTitle className="text-xl font-bold">Kamp tercihlerin</DialogTitle>
          <div className="divide-y">
            {AMENITIES.map(a => (
              <label key={a} className="flex min-h-12 cursor-pointer items-center justify-between">
                {AMENITY_META[a].label}
                <input className="size-5 accent-primary" type="checkbox" checked={amenities.includes(a)}
                  onChange={e => setAmenities(e.target.checked ? [...amenities, a] : amenities.filter(item => item !== a))} />
              </label>
            ))}
            <label className="flex min-h-12 items-center justify-between">Yalnızca ücretsiz
              <input className="size-5 accent-primary" type="checkbox" checked={free} onChange={e => setFree(e.target.checked)} />
            </label>
          </div>
          <div className="flex justify-between">
            <button type="button" className="cursor-pointer underline" onClick={() => { setAmenities([]); setFree(false) }}>Temizle</button>
            <DialogClose className="h-12 cursor-pointer rounded-xl bg-primary px-6 font-semibold text-white">Tamam</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
      <button type="submit" className="find"><Search size={20} />Kamp bul</button>
      <button type="submit" formAction="/harita" className="map"><Map size={20} />Haritada gör</button>
    </form>
  )
}
