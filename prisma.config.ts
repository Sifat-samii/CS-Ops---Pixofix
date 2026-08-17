import "dotenv/config";
import { defineConfig } from "prisma/config";

import { resolvePrismaDatasourceUrl } from "./lib/prisma-datasource-url";

const databaseUrl = resolvePrismaDatasourceUrl();

if (!databaseUrl) {
  throw new Error(
    "Prisma CLI requires TEST_DATABASE_URL, MIGRATION_DATABASE_URL, or DATABASE_URL",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: databaseUrl,
  },
});
