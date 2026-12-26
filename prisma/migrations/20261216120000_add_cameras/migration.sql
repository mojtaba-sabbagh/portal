-- CreateEnum
CREATE TYPE "CameraStatus" AS ENUM ('On', 'Off', 'Unknown');

-- CreateTable
CREATE TABLE "cameras" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "ip" VARCHAR(64),
    "mac" VARCHAR(32),
    "status" "CameraStatus" NOT NULL DEFAULT 'On',
    "device_type" VARCHAR(120),
    "brand" VARCHAR(120),
    "megapixel" DOUBLE PRECISION,
    "region" VARCHAR(120),
    "image_path" VARCHAR(500),
    "notes" TEXT,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cameras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nvrs" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "ip" VARCHAR(64),
    "description" VARCHAR(500),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nvrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "camera_nvrs" (
    "id" SERIAL NOT NULL,
    "camera_id" INTEGER NOT NULL,
    "nvr_id" INTEGER NOT NULL,
    "channel" INTEGER,

    CONSTRAINT "camera_nvrs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ip_addresses" (
    "id" SERIAL NOT NULL,
    "ip" VARCHAR(64) NOT NULL,
    "note" VARCHAR(255),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ip_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "cameras_ip_key" ON "cameras"("ip");

-- CreateIndex
CREATE UNIQUE INDEX "cameras_mac_key" ON "cameras"("mac");

-- CreateIndex
CREATE UNIQUE INDEX "nvrs_name_key" ON "nvrs"("name");

-- CreateIndex
CREATE UNIQUE INDEX "camera_nvrs_camera_id_nvr_id_key" ON "camera_nvrs"("camera_id", "nvr_id");

-- CreateIndex
CREATE INDEX "camera_nvrs_nvr_id_idx" ON "camera_nvrs"("nvr_id");

-- CreateIndex
CREATE UNIQUE INDEX "ip_addresses_ip_key" ON "ip_addresses"("ip");

-- AddForeignKey
ALTER TABLE "camera_nvrs" ADD CONSTRAINT "camera_nvrs_camera_id_fkey" FOREIGN KEY ("camera_id") REFERENCES "cameras"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "camera_nvrs" ADD CONSTRAINT "camera_nvrs_nvr_id_fkey" FOREIGN KEY ("nvr_id") REFERENCES "nvrs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
