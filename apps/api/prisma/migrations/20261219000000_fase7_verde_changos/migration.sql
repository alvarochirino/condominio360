-- CreateEnum
CREATE TYPE "TreeStage" AS ENUM ('ADULTO', 'JOVEN');

-- CreateEnum
CREATE TYPE "TreeCareKind" AS ENUM ('ADOPCION', 'REGAR', 'HOJAS', 'PLAGAS', 'MEDIR', 'FOTO');

-- CreateEnum
CREATE TYPE "KidsContentKind" AS ENUM ('VIDEO', 'QUIZ', 'NORMA');

-- CreateTable
CREATE TABLE "CarbonFactor" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scientific" TEXT NOT NULL,
    "kgPerYear" DOUBLE PRECISION NOT NULL,
    "color" TEXT NOT NULL,

    CONSTRAINT "CarbonFactor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tree" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "speciesId" TEXT NOT NULL,
    "stage" "TreeStage" NOT NULL,
    "code" TEXT,
    "area" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "planted" TEXT,
    "lastWateredAt" TIMESTAMP(3),
    "photoUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tree_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreeAdoption" (
    "id" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kidId" TEXT NOT NULL,
    "nickname" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "TreeAdoption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TreeCareLog" (
    "id" TEXT NOT NULL,
    "treeId" TEXT NOT NULL,
    "userId" TEXT,
    "kind" "TreeCareKind" NOT NULL,
    "text" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "heightCm" INTEGER,
    "inLog" BOOLEAN NOT NULL DEFAULT true,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TreeCareLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidProfile" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "age" INTEGER NOT NULL,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentText" TEXT NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KidProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidsContent" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" "KidsContentKind" NOT NULL,
    "audience" TEXT,
    "title" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KidsContent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KidsProgress" (
    "userId" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 0,
    "mode" TEXT NOT NULL DEFAULT 'changuito',
    "badges" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KidsProgress_pkey" PRIMARY KEY ("userId","condominiumId")
);

-- CreateTable
CREATE TABLE "Badge" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minPoints" INTEGER NOT NULL,

    CONSTRAINT "Badge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CarbonFactor_condominiumId_key_key" ON "CarbonFactor"("condominiumId", "key");

-- CreateIndex
CREATE INDEX "Tree_condominiumId_stage_idx" ON "Tree"("condominiumId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Tree_condominiumId_code_key" ON "Tree"("condominiumId", "code");

-- CreateIndex
CREATE INDEX "TreeAdoption_treeId_endedAt_idx" ON "TreeAdoption"("treeId", "endedAt");

-- CreateIndex
CREATE INDEX "TreeCareLog_treeId_at_idx" ON "TreeCareLog"("treeId", "at");

-- CreateIndex
CREATE INDEX "KidProfile_userId_condominiumId_idx" ON "KidProfile"("userId", "condominiumId");

-- CreateIndex
CREATE INDEX "KidsContent_condominiumId_kind_audience_idx" ON "KidsContent"("condominiumId", "kind", "audience");

-- CreateIndex
CREATE UNIQUE INDEX "Badge_condominiumId_name_key" ON "Badge"("condominiumId", "name");

-- AddForeignKey
ALTER TABLE "CarbonFactor" ADD CONSTRAINT "CarbonFactor_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tree" ADD CONSTRAINT "Tree_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tree" ADD CONSTRAINT "Tree_speciesId_fkey" FOREIGN KEY ("speciesId") REFERENCES "CarbonFactor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreeAdoption" ADD CONSTRAINT "TreeAdoption_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "Tree"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreeAdoption" ADD CONSTRAINT "TreeAdoption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreeAdoption" ADD CONSTRAINT "TreeAdoption_kidId_fkey" FOREIGN KEY ("kidId") REFERENCES "KidProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreeCareLog" ADD CONSTRAINT "TreeCareLog_treeId_fkey" FOREIGN KEY ("treeId") REFERENCES "Tree"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TreeCareLog" ADD CONSTRAINT "TreeCareLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidProfile" ADD CONSTRAINT "KidProfile_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidProfile" ADD CONSTRAINT "KidProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidsContent" ADD CONSTRAINT "KidsContent_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidsProgress" ADD CONSTRAINT "KidsProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidsProgress" ADD CONSTRAINT "KidsProgress_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Badge" ADD CONSTRAINT "Badge_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

