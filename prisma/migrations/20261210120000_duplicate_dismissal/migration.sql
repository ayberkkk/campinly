-- "Farklı yerler": mükerrer aday çiftini kalıcı gizleme (aId < bId sıralı çift; aşama f dilim 2).
CREATE TABLE "DuplicateDismissal" (
    "aId" TEXT NOT NULL,
    "bId" TEXT NOT NULL,
    "dismissedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DuplicateDismissal_pkey" PRIMARY KEY ("aId","bId")
);
