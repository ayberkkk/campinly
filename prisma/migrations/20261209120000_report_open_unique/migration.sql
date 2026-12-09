-- Aynı üye aynı hedefe yalnızca bir AÇIK şikâyet tutabilir (eşzamanlı gönderimleri yakalar).
-- Kısmi indeks Prisma şemasında ifade edilemez; bkz. lib/services/review-social.ts createReport.
CREATE UNIQUE INDEX "Report_open_unique" ON "Report" ("reporterId", "targetType", "targetId") WHERE "status" = 'OPEN';
