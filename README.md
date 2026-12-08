# Campinly

Türkiye kamp rehberi ve topluluğu (Next.js 16 · Prisma 7 · PostgreSQL/PostGIS · Auth.js v5). Bu README **aşama (a)** için: altyapı, şema, seed ve kimlik doğrulama.

## Kurulum (geliştirme)

```bash
cp .env.example .env            # AUTH_SECRET üret (aşağıda)
docker compose up -d            # yalnızca altyapı: postgis, minio (+bucket), mailpit
npm install
npm run db:generate             # Prisma istemcisi (lib/generated, gitignored)
npm run db:migrate              # migration'ları uygula
npm run db:seed                 # iller, kullanıcılar, ~20 kamp, forum
npm run dev                     # http://localhost:3100
```

### Port ve adresler

| Servis | Adres |
|---|---|
| Uygulama | http://localhost:3100 |
| Postgres/PostGIS | `localhost:5455` (`campinly` / `campinly`) |
| MinIO API / konsol | http://localhost:9010 / http://localhost:9011 (`campinly` / `campinly-secret`) |
| Mailpit (SMTP / arayüz) | `localhost:1035` / http://localhost:8035 |

### AUTH_SECRET

```bash
openssl rand -base64 32     # veya: npx auth secret
```
Üretimde en az 32 karakter olmalı ve `change-me` içermemeli; aksi halde uygulama açılışta durur.

## Dev hesapları (YALNIZCA geliştirme)

> Bu hesaplar herkesçe bilinen parolayla gelir. Seed yalnızca yerel veritabanında (`localhost`/`127.0.0.1`/`db`) çalışır; üretimde çalıştırmayın (`SEED_ALLOW_PRODUCTION=1` ve güçlü `SEED_PASSWORD` gerekir).

Parola (hepsi): `Campinly-Dev-2026!` (`SEED_PASSWORD` ile değiştirilebilir)

| E-posta | Kullanıcı adı | Rol |
|---|---|---|
| admin@campinly.local | admin | ADMIN |
| moderator@campinly.local | moderator | MODERATOR |
| ayse@campinly.local | kampci_ayse | MEMBER |
| mehmet@campinly.local | kampci_mehmet | MEMBER |
| zeynep@campinly.local | kampci_zeynep | MEMBER |

Seed verisindeki koordinatlar yaklaşık, olanak/ücret bilgileri örnektir; doğrulanmamıştır.

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` / `build` / `start` | Next (port 3100); `build` önce Prisma istemcisini üretir |
| `npm run typecheck` / `lint` / `test` | Tip denetimi / ESLint / Vitest (DB ve Mailpit gerektiren entegrasyon testleri dahil) |
| `npm run db:migrate` | `prisma migrate dev` (yeni migration) |
| `npm run db:deploy` | `prisma migrate deploy` (üretim) |
| `npm run db:seed` | Idempotent seed |
| `npm run db:reset` | DB'yi sıfırla + seed (YIKICI, yalnızca dev) |
| `npm run db:studio` | Prisma Studio |
| `npm run import:osm` / `import:boundaries` / `import:official` | Aşama b (şimdilik yer tutucu) |

## Docker ile uygulama (üretim benzeri)

```bash
docker compose --profile app up -d --build
```
`app` servisi `NODE_ENV=production` ile çalışır ve zayıf/varsayılan sırları reddeder: `.env` içinde `AUTH_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` ve `POSTGRES_PASSWORD` **varsayılan dışı** olmalı, `NEXT_PUBLIC_SITE_URL` `https://` olmalı. Compose, eksik sırlarda hata verir (`${VAR:?}`). Geliştirme varsayılanlarıyla (`http://localhost:3100`, `campinly` parolaları) `app` kasıtlı olarak açılmaz; `.env.example`'ı olduğu gibi kullanırsanız konteyner "güvensiz ayarlar" hatasıyla çıkar. Örnek üretim `.env`:

```env
NEXT_PUBLIC_SITE_URL=https://campinly.example
AUTH_SECRET=<openssl rand -base64 32 çıktısı>
POSTGRES_PASSWORD=<güçlü parola>
S3_ACCESS_KEY=<rastgele>
S3_SECRET_KEY=<rastgele, uzun>
TRUST_PROXY_HEADER=x-real-ip
```

MinIO resmî imajları artık yayınlanmadığından Chainguard imajı (digest ile sabit) kullanılır; Mailpit ve aws-cli sürüm etiketiyle sabitlidir.

## İstemci IP'si ve ters vekil (`TRUST_PROXY_HEADER`)

Rate limit IP'ye göre çalışır. İstemci başlıkları sahte gönderebileceğinden **varsayılan `none`**: hiçbir başlığa güvenilmez ve tüm istekler tek kovada toplanır. Uygulama güvenilir bir ters vekilin arkasındaysa vekilin yazdığı başlığı seçin:

| Değer | Ne okunur |
|---|---|
| `none` | hiçbir şey (`unknown`) |
| `x-real-ip` | başlık değeri (vekil istemci değerini ezmeli) |
| `x-forwarded-for` | **sağdan ilk** giriş (en yakın vekilin eklediği; soldakiler sahtedir). Tek vekil varsayımı |
| `cf-connecting-ip` | Cloudflare'in yazdığı başlık |

nginx örneği:

```nginx
location / {
    proxy_pass http://127.0.0.1:3100;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;                 # TRUST_PROXY_HEADER=x-real-ip
    proxy_set_header X-Forwarded-For $remote_addr;           # istemcininkini ezer (zincirleme yok)
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
IPv6 adresleri /64 önekine indirgenir.

## Güvenlik notları

- **Server Actions ve origin:** Next, Server Action isteklerinde `Origin` ile `Host`/`X-Forwarded-Host` eşleşmesini zorunlu kılar. Ters vekil `Host`/`X-Forwarded-Host` değerini korumuyorsa veya birden çok alan adı kullanıyorsanız `next.config.ts` içine ekleyin:
  ```ts
  experimental: { serverActions: { allowedOrigins: ["campinly.example", "www.campinly.example"] } }
  ```
- **Auth.js:** `AUTH_URL` (Docker'da otomatik `NEXT_PUBLIC_SITE_URL`) ve `AUTH_SECRET` zorunlu; Google için geri dönüş: `{SITE_URL}/api/auth/callback/google`.
- Güvenlik başlıkları `next.config.ts` içinde (nosniff, DENY, `frame-ancestors 'none'`, HSTS yalnızca üretimde, jetonlu sayfalarda `no-referrer`). Tam nonce'lu CSP harita ile gelecek.
- Parolalar argon2id; e-posta jetonları yalnızca sha256 özetiyle saklanır (doğrulama 24 sa, sıfırlama 1 sa, tek kullanım).
- Hata kodları: `lib/auth/error-codes.ts` (`/giris?error=` değerleri).

## Yapı (özet)

`auth.ts`/`auth.config.ts` (Auth.js), `proxy.ts` (yönlendirme + KVKK rıza kapısı), `lib/authz.ts` (`can()`), `lib/actions/auth.ts` (server action'lar), `lib/services/*`, `lib/geo/*` (tipli PostGIS SQL), `prisma/` (şema + migration), `scripts/seed.ts`, `docs/` (plan ve sözleşme).
