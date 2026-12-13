import NextAuth from "next-auth"
import { NextResponse } from "next/server"
import { authConfig } from "@/auth.config"
import { isAdminOnlyPath } from "@/lib/admin-paths"
import { CONSENT_PATH } from "@/lib/auth/consent-path"
import { isAdmin, isModerator, isSuspended } from "@/lib/authz"
import { isValidSlug, resolveSlugGate } from "@/lib/campsite-gate"
import { isReservedForumSlug, resolveForumGate } from "@/lib/forum-gate"
import { resolvePageGate } from "@/lib/page-gate"
import { resolveProfileGate } from "@/lib/profile-gate"

// Edge-safe yapılandırma (DB yok). Rol/durum JWT'den okunur; asıl yetki kontrolü sunucuda can() ile yapılır.
const { auth } = NextAuth(authConfig)

export default auth(async (req) => {
  const { pathname, search } = req.nextUrl

  // /kamp/:slug: gerçek 404 / 308 (SEO). Büyük harfli slug küçük harfli kanonik yola yönlenir.
  if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/kamp/")) {
    const m = /^\/kamp\/([^/]+)\/?$/.exec(pathname)
    if (m) {
      let raw: string | null = null
      try {
        raw = decodeURIComponent(m[1])
      } catch {
        raw = null
      }
      const slug = raw?.toLowerCase() ?? null
      if (slug === null || !isValidSlug(slug)) return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
      if (raw !== slug || pathname.endsWith("/")) {
        const url = new URL(`/kamp/${slug}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      const gate = await resolveSlugGate(slug)
      if (gate?.type === "redirect") {
        const url = new URL(`/kamp/${gate.slug}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      if (gate?.type === "notFound") return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
    }
  }
  // /forum/:kategori[/:konu]: bilinmeyen kategori / yayında olmayan konu için gerçek 404 (/forum/yeni ve /forum/ara hariç).
  if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/forum/")) {
    const m = /^\/forum\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname)
    if (m && !(isReservedForumSlug(m[1]) && !m[2])) {
      let rawCat: string | null = null
      let rawTopic: string | null = null
      try {
        rawCat = decodeURIComponent(m[1])
        rawTopic = m[2] ? decodeURIComponent(m[2]) : null
      } catch {
        rawCat = null
      }
      const cat = rawCat?.toLowerCase() ?? null
      const topic = rawTopic?.toLowerCase() ?? null
      if (cat === null || !isValidSlug(cat) || (topic !== null && !isValidSlug(topic))) {
        return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
      }
      if (rawCat !== cat || rawTopic !== topic || pathname.endsWith("/")) {
        const url = new URL(topic ? `/forum/${cat}/${topic}` : `/forum/${cat}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      const gate = await resolveForumGate(cat, topic)
      if (gate?.type === "moved") {
        const url = new URL(`/forum/${gate.to}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      if (gate?.type === "notFound") return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
    }
  }
  // /u/:kullanici: büyük harf 308, geçersiz/yok/ACTIVE olmayan üye için gerçek 404.
  if ((req.method === "GET" || req.method === "HEAD") && pathname.startsWith("/u/")) {
    const m = /^\/u\/([^/]+)\/?$/.exec(pathname)
    if (m) {
      let raw: string | null = null
      try {
        raw = decodeURIComponent(m[1])
      } catch {
        raw = null
      }
      const name = raw?.toLowerCase() ?? null
      if (name === null || !/^[a-z0-9_]{3,20}$/.test(name)) return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
      if (raw !== name || pathname.endsWith("/")) {
        const url = new URL(`/u/${name}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      const gate = await resolveProfileGate(name)
      if (gate?.type === "notFound") return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
    }
  }
  // /blog/:yazı, /blog/konu/:konu, /kamp-alanlari/:il[/:ilçe]: büyük harf 308, olmayan adres gerçek 404.
  if (req.method === "GET" || req.method === "HEAD") {
    const m = /^\/(blog|kamp-alanlari)\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname)
    if (m) {
      const raw = m.slice(2).filter(Boolean)
      const parts = raw.map((p) => p.toLowerCase())
      const section = m[1] as "blog" | "kamp-alanlari"
      const notFound = () => NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
      if (!parts.every(isValidSlug)) return notFound()
      if (raw.some((p, i) => p !== parts[i])) {
        const url = new URL(`/${section}/${parts.join("/")}`, req.nextUrl.origin)
        url.search = search
        return NextResponse.redirect(url, 308)
      }
      if ((await resolvePageGate(section, parts))?.type === "notFound") return notFound()
    }
  }
  const user = req.auth?.user
  const isProtected =
    pathname === "/hesap" || pathname.startsWith("/hesap/") || pathname === "/bildirimler" || pathname === "/admin" || pathname.startsWith("/admin/")

  if (!user) {
    if (!isProtected) return NextResponse.next()
    const url = new URL("/giris", req.nextUrl.origin)
    url.searchParams.set("callbackUrl", pathname + search)
    return NextResponse.redirect(url)
  }

  // KVKK rıza kapısı (ör. Google ile yeni kayıt): onaylanana dek yalnızca onay sayfası, yasal metinler ve
  // çıkış çalışır. Yalnızca sayfa gezintileri (GET/HEAD) yönlendirilir; çıkış bir server action (POST) olduğundan
  // engellenmez. /api, /yasal ve statik dosyalar matcher dışındadır.
  if (
    user.needsConsent &&
    (req.method === "GET" || req.method === "HEAD") &&
    pathname !== CONSENT_PATH &&
    !pathname.startsWith(CONSENT_PATH + "/")
  ) {
    const url = new URL(CONSENT_PATH, req.nextUrl.origin)
    const back = pathname + search
    if (back !== "/") url.searchParams.set("callbackUrl", back)
    return NextResponse.redirect(url)
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const ok = isModerator(user) && !isSuspended({ status: user.status, suspendedUntil: user.suspendedUntil })
    // Yalnızca admin sayfaları (denetim kaydı): moderatöre de 404 (Suspense içi notFound() 200 döndüğü için burada).
    if (!ok || (isAdminOnlyPath(pathname) && !isAdmin(user))) {
      // Yönetim paneli varlığını sızdırma: 404 sayfasını göster.
      return NextResponse.rewrite(new URL("/404", req.nextUrl.origin), { status: 404 })
    }
  }

  return NextResponse.next()
})

export const config = {
  // /api, /yasal, Next iç yolları ve uzantılı statik dosyalar hariç tüm sayfalar.
  // Dikkat: JS string içinde `\\.` → regex'te literal nokta. Tek `\.` yazılırsa matcher yalnızca "/" ile eşleşir
  // (bkz. proxy.test.ts).
  matcher: ["/((?!api|yasal|_next/static|_next/image|.*\\..*).*)"],
}
