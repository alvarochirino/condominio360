-- CreateEnum
CREATE TYPE "EnergyMode" AS ENUM ('SOLAR', 'PEAK_SAVING', 'BACKUP');

-- CreateEnum
CREATE TYPE "EnergyProviderKind" AS ENUM ('SIMULATED', 'HUAWEI_FUSIONSOLAR');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ModuleKey" ADD VALUE 'COMMUNITY';
ALTER TYPE "ModuleKey" ADD VALUE 'PAY';
ALTER TYPE "ModuleKey" ADD VALUE 'ACCESS';
ALTER TYPE "ModuleKey" ADD VALUE 'FACILITY';
ALTER TYPE "ModuleKey" ADD VALUE 'ANALYTICS';

-- AlterTable
ALTER TABLE "ChargeSession" ADD COLUMN     "powerLimitW" INTEGER;

-- CreateTable
CREATE TABLE "EnergySite" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "provider" "EnergyProviderKind" NOT NULL DEFAULT 'SIMULATED',
    "pvKwp" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bessKwh" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "bessKw" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gridKw" DOUBLE PRECISION NOT NULL DEFAULT 80,
    "baseKw" DOUBLE PRECISION NOT NULL DEFAULT 38,
    "mode" "EnergyMode" NOT NULL DEFAULT 'SOLAR',
    "reservePct" INTEGER NOT NULL DEFAULT 30,
    "gridCentsPerKwh" INTEGER NOT NULL DEFAULT 80,
    "emissionFactor" DOUBLE PRECISION NOT NULL DEFAULT 0.45,
    "evFromBess" BOOLEAN NOT NULL DEFAULT false,
    "exportSurplus" BOOLEAN NOT NULL DEFAULT false,
    "outage" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EnergySite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyAsset" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "protocol" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SIMULATOR',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EnergyAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EnergyReading" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "intervalMin" INTEGER NOT NULL DEFAULT 5,
    "pvW" INTEGER NOT NULL,
    "loadW" INTEGER NOT NULL,
    "evW" INTEGER NOT NULL,
    "gridW" INTEGER NOT NULL,
    "exportW" INTEGER NOT NULL DEFAULT 0,
    "curtailW" INTEGER NOT NULL DEFAULT 0,
    "bessChargeW" INTEGER NOT NULL DEFAULT 0,
    "bessDischargeW" INTEGER NOT NULL DEFAULT 0,
    "socPct" DOUBLE PRECISION,
    "shedW" INTEGER NOT NULL DEFAULT 0,
    "evAvailableW" INTEGER NOT NULL DEFAULT 0,
    "outage" BOOLEAN NOT NULL DEFAULT false,
    "cloud" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'simulado',

    CONSTRAINT "EnergyReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GridEvent" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'OUTAGE',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "simulated" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,

    CONSTRAINT "GridEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EnergySite_condominiumId_key" ON "EnergySite"("condominiumId");

-- CreateIndex
CREATE INDEX "EnergyAsset_condominiumId_idx" ON "EnergyAsset"("condominiumId");

-- CreateIndex
CREATE UNIQUE INDEX "EnergyReading_condominiumId_at_key" ON "EnergyReading"("condominiumId", "at");

-- CreateIndex
CREATE INDEX "GridEvent_condominiumId_startedAt_idx" ON "GridEvent"("condominiumId", "startedAt");

-- AddForeignKey
ALTER TABLE "EnergySite" ADD CONSTRAINT "EnergySite_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyAsset" ADD CONSTRAINT "EnergyAsset_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EnergyReading" ADD CONSTRAINT "EnergyReading_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GridEvent" ADD CONSTRAINT "GridEvent_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

