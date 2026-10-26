import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const databaseGlobal = globalThis as unknown as { prisma?: PrismaClient };
let prisma: PrismaClient | undefined;

// Lazy creation keeps static rendering/builds independent of database credentials.
export function getDb(): PrismaClient {
  if (prisma) return prisma;
  if (databaseGlobal.prisma) return (prisma = databaseGlobal.prisma);

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required for database operations.");

  const adapter = new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 });
  prisma = new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== "production") databaseGlobal.prisma = prisma;
  return prisma;
}
