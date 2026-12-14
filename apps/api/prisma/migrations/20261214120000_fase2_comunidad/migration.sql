-- CreateEnum
CREATE TYPE "AccessPassKind" AS ENUM ('VISIT', 'DELIVERY', 'PROVIDER', 'MOVING');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'EWALLET';

-- AlterTable
ALTER TABLE "AccessPass" ADD COLUMN     "kind" "AccessPassKind" NOT NULL DEFAULT 'VISIT';

-- AlterTable
ALTER TABLE "CommonArea" ADD COLUMN     "depositCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "maxPerSlot" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "rules" TEXT,
ADD COLUMN     "slots" TEXT[] DEFAULT ARRAY[]::TEXT[];

