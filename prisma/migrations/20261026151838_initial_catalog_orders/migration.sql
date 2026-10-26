BEGIN;

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('SIMULATED_CONFIRMED');

-- CreateTable
CREATE TABLE "Category" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" UUID NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "imageUrl" VARCHAR(300) NOT NULL,
    "imageAlt" VARCHAR(200) NOT NULL,
    "categoryId" UUID NOT NULL,
    "unitPriceMinor" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "stockQuantity" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Order" (
    "id" UUID NOT NULL,
    "guestTokenHash" CHAR(64) NOT NULL,
    "idempotencyKey" UUID NOT NULL,
    "requestHash" CHAR(64) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'SIMULATED_CONFIRMED',
    "currency" VARCHAR(3) NOT NULL DEFAULT 'USD',
    "subtotalMinor" INTEGER NOT NULL,
    "shippingMinor" INTEGER NOT NULL DEFAULT 0,
    "taxMinor" INTEGER NOT NULL DEFAULT 0,
    "totalMinor" INTEGER NOT NULL,
    "customerName" VARCHAR(120) NOT NULL,
    "customerEmail" VARCHAR(254) NOT NULL,
    "shippingLine1" VARCHAR(200) NOT NULL,
    "shippingLine2" VARCHAR(200) NOT NULL DEFAULT '',
    "shippingCity" VARCHAR(100) NOT NULL,
    "shippingPostalCode" VARCHAR(10) NOT NULL,
    "shippingCountryCode" CHAR(2) NOT NULL DEFAULT 'US',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "productName" VARCHAR(160) NOT NULL,
    "sku" VARCHAR(64) NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPriceMinor" INTEGER NOT NULL,
    "lineTotalMinor" INTEGER NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Category_slug_key" ON "Category"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Product_sku_key" ON "Product"("sku");

-- CreateIndex
CREATE UNIQUE INDEX "Product_slug_key" ON "Product"("slug");

-- CreateIndex
CREATE INDEX "Product_isActive_name_id_idx" ON "Product"("isActive", "name", "id");

-- CreateIndex
CREATE INDEX "Product_categoryId_isActive_unitPriceMinor_id_idx" ON "Product"("categoryId", "isActive", "unitPriceMinor", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Order_guestTokenHash_idempotencyKey_key" ON "Order"("guestTokenHash", "idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_orderId_productId_key" ON "OrderItem"("orderId", "productId");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Prisma does not represent CHECK constraints; keep these in migration history.
ALTER TABLE "Category"
  ADD CONSTRAINT "Category_slug_format_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT "Category_name_nonempty_check" CHECK (length(btrim("name")) > 0);

ALTER TABLE "Product"
  ADD CONSTRAINT "Product_slug_format_check" CHECK ("slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD CONSTRAINT "Product_text_nonempty_check" CHECK (
    length(btrim("sku")) > 0 AND length(btrim("name")) > 0
    AND length(btrim("description")) BETWEEN 1 AND 5000
    AND length(btrim("imageAlt")) > 0
  ),
  ADD CONSTRAINT "Product_image_local_check" CHECK ("imageUrl" ~ '^/products/[a-z0-9][a-z0-9-]*\.(svg|png|jpg|jpeg|webp)$'),
  ADD CONSTRAINT "Product_price_bounds_check" CHECK ("unitPriceMinor" BETWEEN 1 AND 100000),
  ADD CONSTRAINT "Product_stock_bounds_check" CHECK ("stockQuantity" BETWEEN 0 AND 100000),
  ADD CONSTRAINT "Product_currency_check" CHECK ("currency" = 'USD');

ALTER TABLE "Order"
  ADD CONSTRAINT "Order_guest_hash_format_check" CHECK ("guestTokenHash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "Order_request_hash_format_check" CHECK ("requestHash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "Order_currency_check" CHECK ("currency" = 'USD'),
  ADD CONSTRAINT "Order_subtotal_bounds_check" CHECK ("subtotalMinor" BETWEEN 0 AND 495000000),
  ADD CONSTRAINT "Order_zero_fees_check" CHECK ("shippingMinor" = 0 AND "taxMinor" = 0),
  ADD CONSTRAINT "Order_total_arithmetic_check" CHECK ("totalMinor" = "subtotalMinor" + "shippingMinor" + "taxMinor"),
  ADD CONSTRAINT "Order_contact_snapshot_check" CHECK (
    length(btrim("customerName")) > 0 AND length(btrim("customerEmail")) > 0
    AND "customerEmail" = lower(btrim("customerEmail"))
    AND length(btrim("shippingLine1")) > 0 AND length(btrim("shippingCity")) > 0
  ),
  ADD CONSTRAINT "Order_shipping_country_check" CHECK ("shippingCountryCode" = 'US'),
  ADD CONSTRAINT "Order_postal_code_check" CHECK ("shippingPostalCode" ~ '^[0-9]{5}(-[0-9]{4})?$');

ALTER TABLE "OrderItem"
  ADD CONSTRAINT "OrderItem_quantity_bounds_check" CHECK ("quantity" BETWEEN 1 AND 99),
  ADD CONSTRAINT "OrderItem_price_bounds_check" CHECK ("unitPriceMinor" BETWEEN 1 AND 100000),
  ADD CONSTRAINT "OrderItem_line_arithmetic_check" CHECK ("lineTotalMinor" = "quantity" * "unitPriceMinor"),
  ADD CONSTRAINT "OrderItem_snapshot_nonempty_check" CHECK (length(btrim("productName")) > 0 AND length(btrim("sku")) > 0);

-- Cross-row item count/subtotal invariants are enforced by checkout transactions.
COMMIT;
