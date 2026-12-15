-- CreateEnum
CREATE TYPE "TicketKind" AS ENUM ('PREVENTIVE', 'CORRECTIVE');

-- CreateEnum
CREATE TYPE "PowerAllocation" AS ENUM ('PRIORITY', 'EQUAL');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('OPERATIONAL', 'MAINTENANCE', 'OUT_OF_SERVICE');

-- AlterTable
ALTER TABLE "ChargeSession" ADD COLUMN     "batteryKwh" DOUBLE PRECISION,
ADD COLUMN     "idleEndedAt" TIMESTAMP(3),
ADD COLUMN     "idleFeeCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "idleMinutes" INTEGER,
ADD COLUMN     "priority" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "startSoc" INTEGER,
ADD COLUMN     "vehicleLabel" TEXT;

-- AlterTable
ALTER TABLE "Charger" ADD COLUMN     "ownerUnitId" TEXT;

-- AlterTable
ALTER TABLE "MaintenanceTicket" ADD COLUMN     "assetId" TEXT,
ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "kind" "TicketKind" NOT NULL DEFAULT 'CORRECTIVE',
ADD COLUMN     "number" INTEGER,
ADD COLUMN     "provider" TEXT;

-- CreateTable
CREATE TABLE "Asset" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "location" TEXT NOT NULL DEFAULT 'Por asignar',
    "status" "AssetStatus" NOT NULL DEFAULT 'OPERATIONAL',
    "periodDays" INTEGER NOT NULL,
    "lastServiceAt" TIMESTAMP(3),
    "warrantyUntil" TIMESTAMP(3),
    "chargerId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Asset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChargingPolicy" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "evMaxKw" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "allocation" "PowerAllocation" NOT NULL DEFAULT 'PRIORITY',
    "maxSessionMinutes" INTEGER DEFAULT 480,
    "reservationGraceMinutes" INTEGER NOT NULL DEFAULT 15,
    "idleFeeCentsPerHour" INTEGER NOT NULL DEFAULT 0,
    "idleGraceMinutes" INTEGER NOT NULL DEFAULT 15,
    "maxActiveSessionsPerUnit" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChargingPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Asset_chargerId_key" ON "Asset"("chargerId");

-- CreateIndex
CREATE UNIQUE INDEX "Asset_condominiumId_code_key" ON "Asset"("condominiumId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "ChargingPolicy_condominiumId_key" ON "ChargingPolicy"("condominiumId");

-- CreateIndex
CREATE UNIQUE INDEX "MaintenanceTicket_condominiumId_number_key" ON "MaintenanceTicket"("condominiumId", "number");

-- AddForeignKey
ALTER TABLE "MaintenanceTicket" ADD CONSTRAINT "MaintenanceTicket_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Asset" ADD CONSTRAINT "Asset_chargerId_fkey" FOREIGN KEY ("chargerId") REFERENCES "Charger"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChargingPolicy" ADD CONSTRAINT "ChargingPolicy_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Charger" ADD CONSTRAINT "Charger_ownerUnitId_fkey" FOREIGN KEY ("ownerUnitId") REFERENCES "Unit"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Numeración de órdenes existentes por condominio (OT-1001, OT-1002…), por fecha de creación.
UPDATE "MaintenanceTicket" t
SET "number" = n.rn + 1000
FROM (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY "condominiumId" ORDER BY "createdAt", id) AS rn
  FROM "MaintenanceTicket"
) n
WHERE t.id = n.id;

-- Órdenes ya cerradas: fecha de cierre aproximada (última actualización).
UPDATE "MaintenanceTicket" SET "closedAt" = "updatedAt" WHERE status IN ('RESOLVED', 'CLOSED');
