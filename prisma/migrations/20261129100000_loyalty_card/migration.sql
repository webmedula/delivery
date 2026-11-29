-- CreateEnum
CREATE TYPE "LoyaltyStampKind" AS ENUM ('STAMP', 'REWARD');

-- AlterEnum
ALTER TYPE "BusinessType" ADD VALUE 'LOYALTY';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "birthday" TEXT,
ADD COLUMN     "birthdayNoticeYear" INTEGER,
ADD COLUMN     "googleWalletAt" TIMESTAMP(3),
ADD COLUMN     "nearRewardNoticeAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Store" ADD COLUMN     "loyaltyRewardGift" TEXT;

-- CreateTable
CREATE TABLE "LoyaltyStamp" (
    "id" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "kind" "LoyaltyStampKind" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "byName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoyaltyStamp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LoyaltyStamp_customerId_idx" ON "LoyaltyStamp"("customerId");

-- CreateIndex
CREATE INDEX "LoyaltyStamp_storeId_createdAt_idx" ON "LoyaltyStamp"("storeId", "createdAt");

-- AddForeignKey
ALTER TABLE "LoyaltyStamp" ADD CONSTRAINT "LoyaltyStamp_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoyaltyStamp" ADD CONSTRAINT "LoyaltyStamp_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

