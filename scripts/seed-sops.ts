import "dotenv/config";

import { getPrismaClient } from "../lib/prisma";
import { seedSopProcedures } from "../lib/sop/server/sop-seed";

const prisma = getPrismaClient();

try {
  await seedSopProcedures(prisma);
  console.log("Seeded SOP-CS-01 through SOP-CS-04.");
} finally {
  await prisma.$disconnect();
}
