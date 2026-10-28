-- AlterTable
ALTER TABLE "Habit" ADD COLUMN     "taskTag" TEXT;

-- CreateIndex
CREATE INDEX "Habit_ownerId_taskTag_idx" ON "Habit"("ownerId", "taskTag");
