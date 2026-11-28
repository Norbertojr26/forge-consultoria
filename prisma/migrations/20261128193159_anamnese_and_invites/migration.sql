-- AlterTable
ALTER TABLE "User" ADD COLUMN     "anamnesisFilledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Anamnesis" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "goalDetail" TEXT NOT NULL,
    "currentWeightKg" DOUBLE PRECISION NOT NULL,
    "targetWeightKg" DOUBLE PRECISION,
    "trainingExperience" TEXT NOT NULL,
    "monthsTraining" INTEGER,
    "availableDaysPerWeek" INTEGER NOT NULL,
    "trainingLocation" TEXT NOT NULL,
    "injuries" TEXT,
    "surgeries" TEXT,
    "chronicConditions" TEXT,
    "medications" TEXT,
    "currentSupplements" TEXT,
    "dietaryRestrictions" TEXT,
    "averageSleepHours" DOUBLE PRECISION,
    "workType" TEXT,
    "workSchedule" TEXT,
    "stressLevel" INTEGER,
    "alcoholUse" TEXT,
    "smokes" BOOLEAN NOT NULL DEFAULT false,
    "previousErgogenicUse" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Anamnesis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "clerkInviteId" TEXT,
    "trainerId" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    "acceptedAt" TIMESTAMP(3),
    "acceptedUserId" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Anamnesis_userId_key" ON "Anamnesis"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UserInvitation_clerkInviteId_key" ON "UserInvitation"("clerkInviteId");

-- CreateIndex
CREATE INDEX "UserInvitation_trainerId_idx" ON "UserInvitation"("trainerId");

-- CreateIndex
CREATE INDEX "UserInvitation_email_idx" ON "UserInvitation"("email");

-- AddForeignKey
ALTER TABLE "Anamnesis" ADD CONSTRAINT "Anamnesis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserInvitation" ADD CONSTRAINT "UserInvitation_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
