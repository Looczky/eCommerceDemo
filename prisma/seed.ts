import "dotenv/config";
import { access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { categories, products } from "./catalog";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required to seed the catalog.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 5_000 }) });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function seed() {
  const ids = new Set<string>();
  for (const category of categories) {
    if (!uuid.test(category.id) || !slugPattern.test(category.slug) || !category.name.trim()) {
      throw new Error("Invalid category seed fixture.");
    }
  }
  for (const product of products) {
    if (!uuid.test(product.id) || ids.has(product.id) || !slugPattern.test(product.slug)
      || !Number.isInteger(product.unitPriceMinor) || product.unitPriceMinor < 1 || product.unitPriceMinor > 100_000
      || !Number.isInteger(product.stockQuantity) || product.stockQuantity < 0 || product.stockQuantity > 100_000
      || !product.name.trim() || product.description.length > 5_000
      || !categories.some((category) => category.id === product.categoryId)) {
      throw new Error(`Invalid product seed fixture: ${product.slug}`);
    }
    ids.add(product.id);
    const assetName = product.imageUrl.replace("/products/", "");
    await access(fileURLToPath(new URL(`./assets/products/${assetName}`, import.meta.url)));
  }

  await db.$transaction(async (tx) => {
    for (const category of categories) {
      await tx.category.upsert({ where: { id: category.id }, create: category, update: { slug: category.slug, name: category.name } });
    }
    for (const product of products) {
      // Price and inventory are creation defaults. Never restore sold stock or
      // overwrite a deliberate price change during normal repeat seeding.
      const { unitPriceMinor: _price, stockQuantity: _stock, ...descriptiveFields } = product;
      void _price;
      void _stock;
      await tx.product.upsert({ where: { id: product.id }, create: product, update: descriptiveFields });
    }
  });
  console.log(`Seeded ${categories.length} categories and ${products.length} products (${products.filter((p) => p.isActive).length} active). Existing prices and stock preserved.`);
}

seed().catch(() => {
  console.error("Catalog seed failed. Verify fixtures, asset files, migrations and database connectivity.");
  process.exitCode = 1;
}).finally(async () => { await db.$disconnect(); });
