CREATE TYPE "ClientContactKind" AS ENUM ('POC', 'CC', 'INTERNAL');

CREATE TABLE "Client" (
    "id" TEXT NOT NULL,
    "internalName" TEXT NOT NULL,
    "companyName" TEXT,
    "country" TEXT,
    "timeZone" TEXT,
    "notes" TEXT,
    "houseAccount" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Client_internalName_key" ON "Client"("internalName");
CREATE INDEX "Client_country_idx" ON "Client"("country");
CREATE INDEX "Client_houseAccount_idx" ON "Client"("houseAccount");

CREATE TABLE "ClientContact" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT,
    "kind" "ClientContactKind" NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ClientContact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ClientContact_clientId_idx" ON "ClientContact"("clientId");
CREATE INDEX "ClientContact_email_idx" ON "ClientContact"("email");

ALTER TABLE "ClientContact" ADD CONSTRAINT "ClientContact_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;
