-- Fase 12: EcoResidente (catálogo, registros, retos), ranking voluntario por unidad y km por kWh para SMART CHARGE.
-- CreateEnum
CREATE TYPE "EcoCategory" AS ENUM ('RESIDUOS', 'ENERGIA', 'EQUIPOS', 'AGUA', 'MOVILIDAD');

-- CreateEnum
CREATE TYPE "EcoLogStatus" AS ENUM ('VALIDADO', 'PENDIENTE', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "EcoLogSource" AS ENUM ('MANUAL', 'SMART_CHARGE');

-- AlterTable
ALTER TABLE "Condominium" ADD COLUMN     "ecoKmPerKwh" DOUBLE PRECISION NOT NULL DEFAULT 6;

-- AlterTable
ALTER TABLE "Unit" ADD COLUMN     "ecoRankingOptIn" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "EcoAction" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "category" "EcoCategory" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "co2eKgPerUnit" DOUBLE PRECISION NOT NULL,
    "waterLPerUnit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "energyWhPerUnit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pointsPerUnit" DOUBLE PRECISION NOT NULL,
    "maxPerDay" DOUBLE PRECISION,
    "requiresProof" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcoAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcoActionLog" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "actionId" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "date" TEXT NOT NULL,
    "note" TEXT,
    "photoFileId" TEXT,
    "status" "EcoLogStatus" NOT NULL DEFAULT 'VALIDADO',
    "source" "EcoLogSource" NOT NULL DEFAULT 'MANUAL',
    "reviewNote" TEXT,
    "co2eKg" DOUBLE PRECISION NOT NULL,
    "waterL" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "energyWh" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "points" INTEGER NOT NULL,
    "chargeSessionId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EcoActionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EcoChallenge" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "actionId" TEXT,
    "category" "EcoCategory",
    "target" DOUBLE PRECISION NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EcoChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EcoAction_condominiumId_key_key" ON "EcoAction"("condominiumId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "EcoActionLog_chargeSessionId_key" ON "EcoActionLog"("chargeSessionId");

-- CreateIndex
CREATE INDEX "EcoActionLog_condominiumId_date_idx" ON "EcoActionLog"("condominiumId", "date");

-- CreateIndex
CREATE INDEX "EcoActionLog_userId_date_idx" ON "EcoActionLog"("userId", "date");

-- CreateIndex
CREATE INDEX "EcoChallenge_condominiumId_endDate_idx" ON "EcoChallenge"("condominiumId", "endDate");

-- AddForeignKey
ALTER TABLE "EcoAction" ADD CONSTRAINT "EcoAction_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoActionLog" ADD CONSTRAINT "EcoActionLog_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoActionLog" ADD CONSTRAINT "EcoActionLog_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoActionLog" ADD CONSTRAINT "EcoActionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoActionLog" ADD CONSTRAINT "EcoActionLog_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "EcoAction"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoChallenge" ADD CONSTRAINT "EcoChallenge_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EcoChallenge" ADD CONSTRAINT "EcoChallenge_actionId_fkey" FOREIGN KEY ("actionId") REFERENCES "EcoAction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

