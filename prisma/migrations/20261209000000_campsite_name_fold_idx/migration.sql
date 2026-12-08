-- Türkçe-duyarlı isim araması (lib/services/campsites.ts: foldSql): I/ı/İ -> i, çğöşü -> cgosu, küçük harf.
-- Aynı ifade sorguda birebir kullanılır; GIN trigram indeksi `LIKE '%..%'` ve `<%` için kullanılır.
CREATE INDEX "Campsite_name_fold_trgm_idx" ON "Campsite"
  USING GIN ((lower(translate("name", 'İIıÇçĞğÖöŞşÜüÂâÎîÛû', 'iiiccggoossuuaaiiuu'))) gin_trgm_ops);

-- Prisma, String[] için DEFAULT yazmaz; eski/ham eklenen satırlarda NULL kalmış olabilir. SQL tarafı COALESCE kullanır,
-- ama temiz olsun diye boş diziye çevir.
UPDATE "Campsite" SET "lockedFields" = '{}' WHERE "lockedFields" IS NULL;
