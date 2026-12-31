-- AlterTable
ALTER TABLE "User" ADD COLUMN     "emailRemindersEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reminderDaysBefore" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "remindersEmailedOn" TIMESTAMP(3);
