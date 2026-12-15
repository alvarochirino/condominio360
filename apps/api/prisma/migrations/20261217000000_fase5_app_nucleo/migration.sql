-- AlterEnum
ALTER TYPE "ChargeBilling" ADD VALUE 'TARJETA_AL_TERMINAR';

-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN     "art" TEXT,
ADD COLUMN     "dates" JSONB,
ADD COLUMN     "details" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "responsible" TEXT;

-- AlterTable
ALTER TABLE "ChargeSession" ADD COLUMN     "notify80" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "notifyEnd" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ChargerReservation" ADD COLUMN     "billing" "ChargeBilling" NOT NULL DEFAULT 'EXPENSAS',
ADD COLUMN     "estimatedMinutes" INTEGER,
ADD COLUMN     "estimatedWh" INTEGER,
ADD COLUMN     "startSoc" INTEGER;

-- AlterTable
ALTER TABLE "EnergyPack" ADD COLUMN     "color" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "checkoutExpiresAt" TIMESTAMP(3),
ADD COLUMN     "concept" TEXT;

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "kind" "VehicleKind" NOT NULL,
    "name" TEXT NOT NULL,
    "plate" TEXT NOT NULL,
    "batteryKwh" DOUBLE PRECISION NOT NULL,
    "maxKw" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Vehicle_condominiumId_idx" ON "Vehicle"("condominiumId");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_unitId_plate_key" ON "Vehicle"("unitId", "plate");

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vehicle" ADD CONSTRAINT "Vehicle_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
