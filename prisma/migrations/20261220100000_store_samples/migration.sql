-- Amostra pronta: loja montada pelo administrador para oferecer a um lojista (prospecção).
ALTER TABLE "Store" ADD COLUMN "sampleToken" TEXT,
ADD COLUMN "sampleContact" TEXT,
ADD COLUMN "sampleClaimedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Store_sampleToken_key" ON "Store"("sampleToken");
