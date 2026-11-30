-- AlterTable
ALTER TABLE "Job" ADD COLUMN     "experience" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "hourlyPay" INTEGER,
ADD COLUMN     "jobType" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "location" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "monthlyPay" INTEGER;
