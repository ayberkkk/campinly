# Aşama (a) — Ekip sözleşmesi (bc / fr / cd)

Kapsam: Docker (postgis, minio, mailpit) + Prisma şema (tam veri modeli, docs/PLAN.md §2) + PostGIS migration + seed + Auth (e-posta/şifre, Google, e-posta doğrulama, şifre sıfırlama, rate limit) + uygulama kabuğu ve auth ekranları.

Next.js **16.5** (App Router). Kod yazmadan önce `node_modules/next/dist/docs/` içindeki ilgili rehberi oku (ör. `middleware` → `proxy` olarak yeniden adlandırıldı, async `params`/`searchParams`, cache API'leri). Prisma **7.10** (driver adapter `@prisma/adapter-pg`, `prisma.config.ts`). Auth.js **v5 beta** (`next-auth@beta`). Zod **4**. Tailwind **4** + shadcn (kurulu, `components/ui/*`).

Bağımlılıklar kurulu. **`npm install` yalnızca bc çalıştırır.** fr yeni paket/shadcn bileşeni gerekirse çalışmasını bitirince raporunda listeler; yalnızca `npx shadcn@latest add <ad>` kullanabilir (bc ile aynı anda değil — bc'nin `npm i` yapmadığını varsay, gerekirse yine raporla).

## Port'lar (makinede başka projeler çalışıyor)
| Servis | Host port |
|---|---|
| Next dev | 3100 (`next dev -p 3100`) |
| Postgres/PostGIS | 5455 |
| MinIO API / console | 9010 / 9011 |
| Mailpit SMTP / UI | 1035 / 8035 |

## Dosya sahipliği
**bc:** `docker-compose.yml`, `Dockerfile`, `.dockerignore`, `.env.example`, `.env` (gitignored), `prisma/**`, `prisma.config.ts`, `auth.ts`, `auth.config.ts`, `proxy.ts`, `lib/db.ts`, `lib/auth/**`, `lib/actions/**`, `lib/services/**`, `lib/validation/**`, `lib/mail/**`, `lib/rate-limit.ts`, `lib/authz.ts`, `lib/storage/**`, `lib/env.ts`, `scripts/**`, `data/**`, `app/api/**`, `next.config.ts`, `package.json` (scripts), `vitest.config.ts`, `**/*.test.ts`.
**fr:** `app/globals.css`, `app/layout.tsx`, `app/page.tsx`, `app/(site)/**`, `app/(auth)/**`, `components/**` (ui/ dahil), `public/**`, `DESIGN.md`, `lib/ui/**`.
Başkasının dosyası gerekiyorsa değiştirme; raporunda yaz.

## Auth sözleşmesi (bc yazar, fr kullanır)
`lib/actions/types.ts`:
```ts
export type ActionState = {
  ok?: boolean
  message?: string                       // Türkçe, kullanıcıya gösterilir
  fieldErrors?: Record<string, string[]>  // alan adı → Türkçe hata mesajları
  values?: Record<string, string>         // hata durumunda formu doldurmak için (şifreler hariç)
}
export const initialActionState: ActionState = {}
```
`lib/actions/auth.ts` (`"use server"`, hepsi `useActionState` ile uyumlu `(prev: ActionState, formData: FormData) => Promise<ActionState>` — aksi belirtilmedikçe):
| Action | FormData alanları | Başarıda |
|---|---|---|
| `registerAction` | `email`, `username`, `password`, `passwordConfirm`, `kvkkAccepted` ("on", zorunlu), `abroadConsent` ("on", zorunlu — Google girişi/e-posta altyapısı için yurt dışı aktarım), `marketingConsent` ("on", opsiyonel) | `{ok:true, message}` → doğrulama e-postası gönderildi |
| `loginAction` | `email`, `password`, `callbackUrl?` | redirect(callbackUrl \|\| "/") ; doğrulanmamışsa `{message, fieldErrors?, ok:false}` + `values.unverified="1"` |
| `resendVerificationAction` | `email` | her zaman aynı genel mesaj (hesap varlığı sızdırılmaz) |
| `verifyEmailAction` | `token` | `{ok:true}` veya `{ok:false,message}` (süresi dolmuş/geçersiz) |
| `requestPasswordResetAction` | `email` | her zaman aynı genel mesaj |
| `resetPasswordAction` | `token`, `password`, `passwordConfirm` | redirect("/giris?sifirlandi=1") |
| `googleSignInAction` | `callbackUrl?` | Google'a yönlendirir (form action, prev yok: `(formData) => Promise<void>`) |
| `signOutAction` | — | `() => Promise<void>`, redirect("/") |

Oturum: `import { auth } from "@/auth"` → `session?.user` = `{ id, email, username, name, image, role: "MEMBER"|"MODERATOR"|"ADMIN" }`.
`GOOGLE_CLIENT_ID` boşsa Google butonu gizlenir: `lib/auth/providers.ts` içinde `export const googleEnabled: boolean` (server-only).

Kurallar: kullanıcı adı `^[a-z0-9_]{3,20}$` (küçük harf), şifre min 10 karakter. Doğrulama linki: `/e-posta-dogrula?token=...` — sayfa token'ı **GET'te tüketmez**, "E-postamı doğrula" butonu `verifyEmailAction` çağırır (e-posta tarayıcılarının linki önceden açmasına karşı). Şifre sıfırlama linki: `/sifre-sifirla?token=...`.

## Rotalar (fr sayfaları)
`/` ana sayfa · `/giris` · `/kayit` · `/e-posta-dogrula` · `/dogrulama-bekleniyor` · `/sifremi-unuttum` · `/sifre-sifirla` · `/hesap` (korumalı, basit yer tutucu) · `/yasal/aydinlatma-metni` · `/yasal/acik-riza` · `/yasal/kullanim-sartlari` · `/yasal/veri-kaynaklari` (OSM ODbL atfı).

## Açık sorulara verilen varsayılanlar (kullanıcı onaylı başlangıç)
Overpass public endpoint (env ile değişir) · nearSea/forested içe aktarmada otomatik tespit + admin düzeltmesi · il/ilçe sınırları OSM'den bir kez içe aktarılır · SMTP_URL (dev: Mailpit) · `NEXT_PUBLIC_SITE_URL` env · yorumlara her üye yanıt yazabilir.

## Bitti tanımı
`docker compose up -d` → `npm run db:migrate` → `npm run db:seed` → `npm run dev` ile: kayıt → Mailpit'te doğrulama e-postası → doğrula → giriş → header'da kullanıcı menüsü → çıkış. `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` temiz. Commit yok.
