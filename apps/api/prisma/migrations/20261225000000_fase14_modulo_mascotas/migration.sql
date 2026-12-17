-- CreateEnum
CREATE TYPE "PetSpecies" AS ENUM ('CANINO', 'FELINO', 'AVE', 'CONEJO', 'OTRO');

-- CreateEnum
CREATE TYPE "PetSex" AS ENUM ('MACHO', 'HEMBRA');

-- CreateEnum
CREATE TYPE "PetServiceKind" AS ENUM ('PASEO', 'BANO_CORTE', 'HOSPEDAJE', 'TRANSPORTE');

-- CreateEnum
CREATE TYPE "PetServicePeriod" AS ENUM ('UNICO', 'NOCHE');

-- CreateEnum
CREATE TYPE "PetBookingStatus" AS ENUM ('SOLICITADA', 'CONFIRMADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "PetBilling" AS ENUM ('EXPENSAS', 'PAGO_AHORA');

-- CreateEnum
CREATE TYPE "PetTipKind" AS ENUM ('ALIMENTACION', 'CUIDADO', 'RECREACION', 'SALUD');

-- AlterEnum
ALTER TYPE "ModuleKey" ADD VALUE 'PETS';

-- AlterTable
ALTER TABLE "Condominium" ADD COLUMN     "petRules" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "Pet" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "species" "PetSpecies" NOT NULL,
    "breed" TEXT,
    "sex" "PetSex",
    "sterilized" BOOLEAN,
    "birthDate" TEXT,
    "microchip" TEXT,
    "allergies" TEXT,
    "color" TEXT,
    "municipalRegistry" TEXT,
    "photoFileId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetVaccination" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "vaccine" TEXT NOT NULL,
    "appliedAt" TEXT NOT NULL,
    "nextAt" TEXT,
    "remindDaysBefore" INTEGER NOT NULL DEFAULT 7,
    "vetName" TEXT,
    "proofFileId" TEXT,
    "remindedAt" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetVaccination_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetTreatment" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "dose" TEXT NOT NULL,
    "everyHours" INTEGER NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "days" INTEGER NOT NULL,
    "notes" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetTreatment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetDose" (
    "id" TEXT NOT NULL,
    "treatmentId" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "takenAt" TIMESTAMP(3),
    "remindedAt" TIMESTAMP(3),

    CONSTRAINT "PetDose_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetServiceItem" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" "PetServiceKind" NOT NULL,
    "name" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "period" "PetServicePeriod" NOT NULL DEFAULT 'UNICO',
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetServiceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetBooking" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "petId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3),
    "nights" INTEGER,
    "notes" TEXT,
    "priceCents" INTEGER NOT NULL,
    "status" "PetBookingStatus" NOT NULL DEFAULT 'SOLICITADA',
    "billing" "PetBilling" NOT NULL,
    "chargeId" TEXT,
    "assignedTo" TEXT,
    "report" TEXT,
    "rating" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PetBooking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetTip" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" "PetTipKind" NOT NULL,
    "species" "PetSpecies",
    "minMonths" INTEGER,
    "maxMonths" INTEGER,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetTip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PetTipRead" (
    "tipId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "helpful" BOOLEAN,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PetTipRead_pkey" PRIMARY KEY ("tipId","userId")
);

-- CreateTable
CREATE TABLE "VetContact" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT,
    "is24h" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VetContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Pet_microchip_key" ON "Pet"("microchip");

-- CreateIndex
CREATE INDEX "Pet_condominiumId_unitId_idx" ON "Pet"("condominiumId", "unitId");

-- CreateIndex
CREATE INDEX "PetVaccination_condominiumId_nextAt_idx" ON "PetVaccination"("condominiumId", "nextAt");

-- CreateIndex
CREATE INDEX "PetVaccination_petId_idx" ON "PetVaccination"("petId");

-- CreateIndex
CREATE INDEX "PetTreatment_petId_idx" ON "PetTreatment"("petId");

-- CreateIndex
CREATE INDEX "PetDose_treatmentId_dueAt_idx" ON "PetDose"("treatmentId", "dueAt");

-- CreateIndex
CREATE INDEX "PetDose_dueAt_idx" ON "PetDose"("dueAt");

-- CreateIndex
CREATE INDEX "PetServiceItem_condominiumId_kind_idx" ON "PetServiceItem"("condominiumId", "kind");

-- CreateIndex
CREATE INDEX "PetBooking_condominiumId_status_idx" ON "PetBooking"("condominiumId", "status");

-- CreateIndex
CREATE INDEX "PetBooking_unitId_idx" ON "PetBooking"("unitId");

-- CreateIndex
CREATE INDEX "PetTip_condominiumId_idx" ON "PetTip"("condominiumId");

-- CreateIndex
CREATE INDEX "VetContact_condominiumId_idx" ON "VetContact"("condominiumId");

-- AddForeignKey
ALTER TABLE "Pet" ADD CONSTRAINT "Pet_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pet" ADD CONSTRAINT "Pet_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pet" ADD CONSTRAINT "Pet_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetVaccination" ADD CONSTRAINT "PetVaccination_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetTreatment" ADD CONSTRAINT "PetTreatment_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetDose" ADD CONSTRAINT "PetDose_treatmentId_fkey" FOREIGN KEY ("treatmentId") REFERENCES "PetTreatment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetBooking" ADD CONSTRAINT "PetBooking_petId_fkey" FOREIGN KEY ("petId") REFERENCES "Pet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetBooking" ADD CONSTRAINT "PetBooking_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "PetServiceItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PetTipRead" ADD CONSTRAINT "PetTipRead_tipId_fkey" FOREIGN KEY ("tipId") REFERENCES "PetTip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

