-- Rozet tanımları (aşama e). Seed'e bağımlı değil; yeniden çalıştırılabilir (code üzerinden upsert).
-- Kaynak: lib/services/badges.ts BADGES (ad/açıklama/ikon burada da aynı olmalı).
INSERT INTO "Badge" ("id", "code", "name", "description", "icon") VALUES
  ('badge_first_review', 'FIRST_REVIEW', 'İlk yorum', 'Bir kamp alanı için ilk yorumunu yazdın.', 'message-square'),
  ('badge_reviewer', 'REVIEWER', 'Yorumcu', '10 kamp alanı hakkında yorum yazdın.', 'messages-square'),
  ('badge_photographer', 'PHOTOGRAPHER', 'Fotoğrafçı', '5 fotoğrafın onaylandı ve yayında.', 'camera'),
  ('badge_first_stay', 'FIRST_STAY', 'İlk kamp', 'İlk kamp yaptığın yeri işaretledin.', 'tent'),
  ('badge_ten_stays', 'TEN_STAYS', 'Gezgin', '10 farklı yerde kamp yaptığını işaretledin.', 'map'),
  ('badge_forum_starter', 'FORUM_STARTER', 'Konu açan', 'Forumda ilk konunu açtın.', 'message-circle-plus'),
  ('badge_forum_regular', 'FORUM_REGULAR', 'Forum müdavimi', 'Forumda 25 ileti yazdın.', 'users')
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "icon" = EXCLUDED."icon";
