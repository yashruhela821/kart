/*
  Warnings:

  - You are about to drop the column `snapName` on the `orders` table. All the data in the column will be lost.
  - You are about to drop the column `snapPhone` on the `orders` table. All the data in the column will be lost.
  - Added the required column `city` to the `addresses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `phoneNumber` to the `addresses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pincode` to the `addresses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `state` to the `addresses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `snapPersonName` to the `orders` table without a default value. This is not possible if the table is not empty.
  - Added the required column `snapPhoneNumber` to the `orders` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "addresses" ADD COLUMN     "city" TEXT NOT NULL,
ADD COLUMN     "phoneNumber" TEXT NOT NULL,
ADD COLUMN     "pincode" TEXT NOT NULL,
ADD COLUMN     "state" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "orders" DROP COLUMN "snapName",
DROP COLUMN "snapPhone",
ADD COLUMN     "snapArea" TEXT,
ADD COLUMN     "snapFlatHouseNo" TEXT,
ADD COLUMN     "snapLandmark" TEXT,
ADD COLUMN     "snapPersonName" TEXT NOT NULL,
ADD COLUMN     "snapPhoneNumber" TEXT NOT NULL;
