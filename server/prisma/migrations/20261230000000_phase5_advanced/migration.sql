-- CreateEnum
CREATE TYPE "Exchange" AS ENUM ('nse', 'bse');

-- CreateEnum
CREATE TYPE "StockTransactionType" AS ENUM ('buy', 'sell', 'dividend', 'bonus', 'split');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('pan_card', 'aadhaar', 'passport', 'driving_licence', 'voter_id', 'birth_certificate', 'property_sale_deed', 'property_tax_receipt', 'vehicle_rc', 'vehicle_insurance', 'puc_certificate', 'bank_passbook', 'fd_certificate', 'insurance_policy', 'investment_statement', 'education_certificate', 'other');

-- CreateEnum
CREATE TYPE "SubscriptionCategory" AS ENUM ('ott', 'internet', 'mobile', 'electricity', 'gas', 'water', 'gym', 'cloud_storage', 'software', 'newspaper', 'other');

-- CreateEnum
CREATE TYPE "BillingCycle" AS ENUM ('monthly', 'quarterly', 'half_yearly', 'annual');

-- AlterTable
ALTER TABLE "BankAccount" ADD COLUMN     "isEmergencyFund" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Loan" ADD COLUMN     "lastEmiPaidOn" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "StockHolding" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "tickerSymbol" TEXT NOT NULL,
    "exchange" "Exchange" NOT NULL,
    "brokerName" TEXT,
    "dematLast4" TEXT,
    "currentPrice" BIGINT NOT NULL DEFAULT 0,
    "priceUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockHolding_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockTransaction" (
    "id" TEXT NOT NULL,
    "holdingId" TEXT NOT NULL,
    "type" "StockTransactionType" NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "price" BIGINT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "brokerage" BIGINT NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "gstNumber" TEXT,
    "pan" TEXT,
    "isComposition" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GSTEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "turnover" BIGINT NOT NULL,
    "taxableValue" BIGINT NOT NULL,
    "cgst" BIGINT NOT NULL DEFAULT 0,
    "sgst" BIGINT NOT NULL DEFAULT 0,
    "igst" BIGINT NOT NULL DEFAULT 0,
    "itcClaimed" BIGINT NOT NULL DEFAULT 0,
    "netGstPayable" BIGINT NOT NULL DEFAULT 0,
    "filed" BOOLEAN NOT NULL DEFAULT false,
    "filedDate" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GSTEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalarySlip" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "employerName" TEXT NOT NULL,
    "grossSalary" BIGINT NOT NULL,
    "basic" BIGINT NOT NULL DEFAULT 0,
    "hra" BIGINT NOT NULL DEFAULT 0,
    "specialAllow" BIGINT NOT NULL DEFAULT 0,
    "otherAllow" BIGINT NOT NULL DEFAULT 0,
    "pfDeduction" BIGINT NOT NULL DEFAULT 0,
    "professionalTax" BIGINT NOT NULL DEFAULT 0,
    "tdsDeducted" BIGINT NOT NULL DEFAULT 0,
    "otherDeductions" BIGINT NOT NULL DEFAULT 0,
    "netTakeHome" BIGINT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalarySlip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "familyMemberId" TEXT,
    "documentType" "DocumentType" NOT NULL,
    "name" TEXT NOT NULL,
    "referenceNumber" TEXT,
    "issueDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "physicalLocation" TEXT,
    "digitalHint" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DocumentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "SubscriptionCategory" NOT NULL,
    "amount" BIGINT NOT NULL,
    "billingCycle" "BillingCycle" NOT NULL,
    "nextDueDate" TIMESTAMP(3) NOT NULL,
    "dueDay" INTEGER NOT NULL,
    "autoPay" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StockHolding_userId_idx" ON "StockHolding"("userId");

-- CreateIndex
CREATE INDEX "StockHolding_userId_tickerSymbol_idx" ON "StockHolding"("userId", "tickerSymbol");

-- CreateIndex
CREATE INDEX "StockTransaction_holdingId_idx" ON "StockTransaction"("holdingId");

-- CreateIndex
CREATE UNIQUE INDEX "BusinessProfile_userId_key" ON "BusinessProfile"("userId");

-- CreateIndex
CREATE INDEX "GSTEntry_userId_fiscalYear_idx" ON "GSTEntry"("userId", "fiscalYear");

-- CreateIndex
CREATE UNIQUE INDEX "GSTEntry_userId_month_year_key" ON "GSTEntry"("userId", "month", "year");

-- CreateIndex
CREATE INDEX "SalarySlip_userId_idx" ON "SalarySlip"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SalarySlip_userId_familyMemberId_month_year_key" ON "SalarySlip"("userId", "familyMemberId", "month", "year");

-- CreateIndex
CREATE INDEX "DocumentRecord_userId_idx" ON "DocumentRecord"("userId");

-- CreateIndex
CREATE INDEX "DocumentRecord_userId_expiryDate_idx" ON "DocumentRecord"("userId", "expiryDate");

-- CreateIndex
CREATE INDEX "Subscription_userId_idx" ON "Subscription"("userId");

-- CreateIndex
CREATE INDEX "Subscription_userId_nextDueDate_idx" ON "Subscription"("userId", "nextDueDate");

-- AddForeignKey
ALTER TABLE "StockHolding" ADD CONSTRAINT "StockHolding_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockHolding" ADD CONSTRAINT "StockHolding_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockTransaction" ADD CONSTRAINT "StockTransaction_holdingId_fkey" FOREIGN KEY ("holdingId") REFERENCES "StockHolding"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BusinessProfile" ADD CONSTRAINT "BusinessProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GSTEntry" ADD CONSTRAINT "GSTEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySlip" ADD CONSTRAINT "SalarySlip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalarySlip" ADD CONSTRAINT "SalarySlip_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRecord" ADD CONSTRAINT "DocumentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRecord" ADD CONSTRAINT "DocumentRecord_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

