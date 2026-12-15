"use client"

/**
 * Forum girişindeki gece fotoğrafının üstündeki kararma örtüsü (app/globals.css ".forum-dusk").
 * Animasyon bitince <html data-forum-dusk="done"> yazılır: aynı sayfa yüklemesinde /forum'a
 * her dönüşte (React Activity yeniden gösterimi dahil) 1,1 sn'lik giriş baştan oynamaz.
 */
export function ForumDusk() {
  return (
    <div
      aria-hidden="true"
      className="forum-dusk absolute inset-0 -z-10 bg-(--forum-ink) opacity-0"
      onAnimationEnd={() => {
        document.documentElement.dataset.forumDusk = "done"
      }}
    />
  )
}
