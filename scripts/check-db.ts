import "dotenv/config";
import { getDb } from "../src/lib/db";

async function main() {
  const db = getDb();
  try {
    await db.$queryRaw`SELECT 1`;
    console.log("PostgreSQL connection successful through Prisma.");
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error("Database check failed. Verify DATABASE_URL and PostgreSQL availability.");
  process.exitCode = 1;
});
