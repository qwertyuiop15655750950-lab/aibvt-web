-- CreateEnum
CREATE TYPE "CreatorTag" AS ENUM ('note', 'camera', 'live');

-- AlterTable
ALTER TABLE "Application" ADD COLUMN     "tags" "CreatorTag"[] DEFAULT ARRAY[]::"CreatorTag"[];

-- AlterTable
ALTER TABLE "Influencer" ADD COLUMN     "amateur" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "tags" "CreatorTag"[] DEFAULT ARRAY[]::"CreatorTag"[];
