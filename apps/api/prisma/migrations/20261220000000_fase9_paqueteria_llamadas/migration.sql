-- CreateEnum
CREATE TYPE "ParcelOptionKind" AS ENUM ('DESCRIPCION', 'EMPRESA');

-- CreateEnum
CREATE TYPE "EmergencyKind" AS ENUM ('ADMINISTRACION', 'BOMBEROS', 'POLICIA', 'AMBULANCIA', 'OTRO');

-- AlterTable
ALTER TABLE "Condominium" ADD COLUMN     "parcelPhotoRequired" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "FileObject" ADD COLUMN     "private" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Parcel" ADD COLUMN     "optionId" TEXT,
ADD COLUMN     "photoFileId" TEXT;

-- CreateTable
CREATE TABLE "ParcelOption" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" "ParcelOptionKind" NOT NULL,
    "label" TEXT NOT NULL,
    "freeText" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ParcelOption_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmergencyContact" (
    "id" TEXT NOT NULL,
    "condominiumId" TEXT NOT NULL,
    "kind" "EmergencyKind" NOT NULL,
    "label" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmergencyContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ParcelOption_condominiumId_kind_idx" ON "ParcelOption"("condominiumId", "kind");

-- CreateIndex
CREATE INDEX "EmergencyContact_condominiumId_idx" ON "EmergencyContact"("condominiumId");

-- AddForeignKey
ALTER TABLE "Parcel" ADD CONSTRAINT "Parcel_optionId_fkey" FOREIGN KEY ("optionId") REFERENCES "ParcelOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Parcel" ADD CONSTRAINT "Parcel_photoFileId_fkey" FOREIGN KEY ("photoFileId") REFERENCES "FileObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParcelOption" ADD CONSTRAINT "ParcelOption_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmergencyContact" ADD CONSTRAINT "EmergencyContact_condominiumId_fkey" FOREIGN KEY ("condominiumId") REFERENCES "Condominium"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Datos iniciales para los condominios existentes (editables desde el panel).
INSERT INTO "ParcelOption" ("id", "condominiumId", "kind", "label", "freeText", "sortOrder")
SELECT gen_random_uuid()::text, c."id", o.kind::"ParcelOptionKind", o.label, o.free, o.ord
FROM "Condominium" c
CROSS JOIN (VALUES
  ('DESCRIPCION', 'Sobre o documento', false, 0), ('DESCRIPCION', 'Caja pequeña', false, 1),
  ('DESCRIPCION', 'Caja mediana', false, 2), ('DESCRIPCION', 'Caja grande', false, 3),
  ('DESCRIPCION', 'Bolsa', false, 4), ('DESCRIPCION', 'Comida o delivery', false, 5),
  ('DESCRIPCION', 'Medicamentos', false, 6), ('DESCRIPCION', 'Frágil', false, 7),
  ('DESCRIPCION', 'Otro', true, 8),
  ('EMPRESA', 'DHL', false, 0), ('EMPRESA', 'PedidosYa', false, 1), ('EMPRESA', 'Yaigo', false, 2),
  ('EMPRESA', 'Correos de Bolivia', false, 3), ('EMPRESA', 'Encomienda de flota', false, 4),
  ('EMPRESA', 'Particular', false, 5), ('EMPRESA', 'Otra', true, 6)
) AS o(kind, label, free, ord);

INSERT INTO "EmergencyContact" ("id", "condominiumId", "kind", "label", "phone", "sortOrder")
SELECT gen_random_uuid()::text, c."id", e.kind::"EmergencyKind", e.label, e.phone, e.ord
FROM "Condominium" c
CROSS JOIN (VALUES ('BOMBEROS', 'Bomberos', '119', 1), ('POLICIA', 'Policía', '110', 2), ('AMBULANCIA', 'Ambulancia', '118', 3)) AS e(kind, label, phone, ord);
