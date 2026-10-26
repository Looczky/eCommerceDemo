import { expect, it } from "vitest";
import { getDb } from "@/lib/db";

it("connects through the shared Prisma client to the isolated PostgreSQL database", async () => {
  const db = getDb();
  try {
    const result = await db.$queryRaw<Array<{ value: number }>>`SELECT 1::integer AS value`;
    expect(result).toEqual([{ value: 1 }]);
  } finally {
    await db.$disconnect();
  }
});
