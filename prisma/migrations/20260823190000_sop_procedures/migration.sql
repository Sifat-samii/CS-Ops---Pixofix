CREATE TYPE "SopStepPriority" AS ENUM (
  'NORMAL',
  'HIGH',
  'CRITICAL'
);

CREATE TABLE "SopProcedure" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "roleTag" TEXT NOT NULL DEFAULT 'CS_EXECUTIVE',
  "clientTag" TEXT,
  "categoryTag" TEXT,
  "ruleText" TEXT NOT NULL DEFAULT '',
  "published" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "SopProcedure_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SopScenario" (
  "id" TEXT NOT NULL,
  "procedureId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "SopScenario_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SopStep" (
  "id" TEXT NOT NULL,
  "scenarioId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "actionItem" TEXT NOT NULL DEFAULT 'I confirm this step is complete.',
  "appPath" TEXT,
  "imageObjectKey" TEXT,
  "priority" "SopStepPriority" NOT NULL DEFAULT 'NORMAL',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "SopStep_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SopProcedure_code_key" ON "SopProcedure"("code");

ALTER TABLE "SopScenario"
  ADD CONSTRAINT "SopScenario_procedureId_fkey"
  FOREIGN KEY ("procedureId") REFERENCES "SopProcedure"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SopStep"
  ADD CONSTRAINT "SopStep_scenarioId_fkey"
  FOREIGN KEY ("scenarioId") REFERENCES "SopScenario"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
