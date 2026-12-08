import Link from "next/link"
import { LocateFixed, MapPin } from "lucide-react"

import { ContourLines } from "@/components/brand/contour"
import { Button, buttonVariants } from "@/components/ui/button"

// Aşama b'de kartlar gerçek il sayfalarına bağlanacak.
const PROVINCES = [
  "Antalya",
  "Muğla",
  "İzmir",
  "Aydın",
  "Çanakkale",
  "Mersin",
  "Bolu",
  "Sakarya",
  "Kastamonu",
  "Artvin",
  "Nevşehir",
  "Rize",
]

const COMMUNITY_POINTS = [
  {
    title: "Yorum ve puan",
    text: "Temizlik, sessizlik, güvenlik, manzara ve ulaşımı ayrı ayrı puanla; hangi mevsimde, ne ile kaldığını yaz.",
  },
  {
    title: "Forum",
    text: "Ekipman, rota ve karavan sorularını sor, kamp arkadaşı ara.",
  },
  {
    title: "Kendi listen",
    text: "Gitmek istediğin ve favori kamp alanlarını kaydet.",
  },
]

export default function HomePage() {
  return (
    <>
      <section aria-labelledby="ana-baslik" className="border-b">
        <div className="px-safe mx-auto grid max-w-6xl gap-8 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-center md:gap-12 md:py-14">
          <div className="flex flex-col">
            <h1 id="ana-baslik" className="text-display font-bold text-primary">
              Çadırını kuracağın yeri bul.
            </h1>
            <p className="mt-4 max-w-[42ch] text-lg leading-relaxed text-muted-foreground">
              Türkiye&apos;deki kamp ve karavan alanları tek haritada. Yola çıkmadan önce, daha önce
              gidenlerin yorumlarından ne bulacağını öğren.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                variant="ember"
                disabled
                aria-describedby="yakin-not"
                className="w-full sm:w-auto"
              >
                <LocateFixed aria-hidden="true" data-icon="inline-start" />
                Yakınımdaki kamplar
              </Button>
              <Link
                href="/kayit"
                className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}
              >
                Üye ol
              </Link>
            </div>
            <p id="yakin-not" className="mt-3 text-sm text-muted-foreground">
              Konumuna göre arama, harita açıldığında burada olacak.
            </p>
          </div>

          {/* Harita alanı: aşama b'de MapLibre bu kapsayıcıya bağlanır. */}
          <section aria-labelledby="harita-baslik" id="harita" data-map-slot>
            <h2 id="harita-baslik" className="sr-only">
              Kamp alanları haritası
            </h2>
            <div className="relative isolate h-[min(58svh,30rem)] min-h-72 overflow-hidden rounded-xl border bg-secondary">
              <ContourLines className="absolute inset-0 -z-10 size-full" />
              <div className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
                <span className="flex size-12 items-center justify-center rounded-full bg-background text-primary shadow-sm ring-1 ring-border">
                  <MapPin className="size-6" aria-hidden="true" />
                </span>
                <p className="font-display text-xl font-semibold text-foreground">Harita çok yakında</p>
                <p className="max-w-[30ch] text-sm text-muted-foreground">
                  Kamp alanları burada pinler halinde görünecek.
                </p>
              </div>
              <p className="absolute right-2 bottom-2 rounded bg-background/90 px-1.5 py-0.5 text-[0.6875rem] text-muted-foreground">
                © OpenStreetMap katkıcıları
              </p>
            </div>
          </section>
        </div>
      </section>

      <section aria-labelledby="iller-baslik" className="px-safe mx-auto w-full max-w-6xl py-10 md:py-14">
        <h2 id="iller-baslik" className="text-title font-semibold">
          İle göre göz at
        </h2>
        <ul className="mt-5 flex flex-wrap gap-2">
          {PROVINCES.map((il) => (
            <li
              key={il}
              className="inline-flex h-10 items-center rounded-full border border-dashed border-input bg-card px-4 text-[0.9375rem] text-muted-foreground"
            >
              {il}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted-foreground">İl sayfaları kamp verileri yüklendiğinde açılacak.</p>
      </section>

      <section
        aria-labelledby="topluluk-baslik"
        className="border-t bg-secondary/60"
      >
        <div className="px-safe mx-auto grid max-w-6xl gap-8 py-10 md:grid-cols-[1fr_1.4fr] md:gap-14 md:py-14">
          <div>
            <h2 id="topluluk-baslik" className="text-title font-semibold">
              Kampçılar için, kampçılardan
            </h2>
            <p className="mt-3 max-w-[40ch] text-muted-foreground">
              Bilgiyi birlikte güncel tutuyoruz. Üye olup gittiğin yerleri paylaşabilirsin.
            </p>
            <Link href="/kayit" className={buttonVariants({ size: "lg", className: "mt-6 w-full sm:w-auto" })}>
              Ücretsiz üye ol
            </Link>
          </div>
          <dl className="divide-y divide-border border-y">
            {COMMUNITY_POINTS.map((p) => (
              <div key={p.title} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
                <dt className="font-display text-lg font-semibold">{p.title}</dt>
                <dd className="text-muted-foreground">{p.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  )
}
