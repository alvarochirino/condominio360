-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "KidsContentKind" ADD VALUE 'PRINCIPIO';
ALTER TYPE "KidsContentKind" ADD VALUE 'CANAL';

-- CreateTable
CREATE TABLE "KidsPrincipleAnswer" (
    "userId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "idx" INTEGER NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KidsPrincipleAnswer_pkey" PRIMARY KEY ("userId","contentId","idx")
);

-- CreateIndex
CREATE INDEX "KidsPrincipleAnswer_condominiumId_idx" ON "KidsPrincipleAnswer"("condominiumId");

-- AddForeignKey
ALTER TABLE "KidsPrincipleAnswer" ADD CONSTRAINT "KidsPrincipleAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KidsPrincipleAnswer" ADD CONSTRAINT "KidsPrincipleAnswer_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "KidsContent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

