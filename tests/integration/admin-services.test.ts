import { createHash, randomBytes, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { getAdminIdentity, loginAdmin, logoutAdmin } from "@/lib/server/admin/auth";
import { getAdminOrder, listAdminOrders, parseAdminOrderFilters, setAdminOrderCompletion } from "@/lib/server/admin/orders";
import { makeAdminTestCredentials } from "../setup/admin-test-credentials";

const db = getDb();
const fixtureOrderIds: string[] = [];
const fixtureTokenHashes: string[] = [];
const credentials = makeAdminTestCredentials();
let validToken = "";

function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }

async function resetThrottle() {
  const expiredWindow = new Date(Date.now() - 16 * 60_000);
  await db.adminLoginThrottle.upsert({
    where: { id: "admin-login" },
    create: { id: "admin-login", windowStartedAt: expiredWindow, attempts: 0, blockedUntil: null },
    update: { windowStartedAt: expiredWindow, attempts: 0, blockedUntil: null },
  });
}

async function signIn(): Promise<string> {
  const result = await loginAdmin({ username: credentials.username, password: credentials.password });
  const hash = tokenHash(result.token);
  fixtureTokenHashes.push(hash);
  return result.token;
}

async function makeOrder(createdAt: Date, id = randomUUID()) {
  const product = await db.product.findFirstOrThrow({ where: { isActive: true }, orderBy: { id: "asc" } });
  const order = await db.order.create({
    data: {
      id,
      guestTokenHash: randomBytes(32).toString("hex"),
      idempotencyKey: randomUUID(),
      requestHash: randomBytes(32).toString("hex"),
      currency: "USD", subtotalMinor: 3674, shippingMinor: 0, taxMinor: 0, totalMinor: 3674,
      customerName: "QA Admin Customer", customerEmail: "private-qa@example.test",
      shippingLine1: "7 QA Avenue", shippingLine2: "Unit 2", shippingCity: "Test City",
      shippingPostalCode: "10001", shippingCountryCode: "US", createdAt,
      items: { create: [{ productId: product.id, productName: "Frozen QA Snapshot", sku: product.sku, quantity: 2, unitPriceMinor: 1837, lineTotalMinor: 3674 }] },
    },
    include: { items: true },
  });
  fixtureOrderIds.push(order.id);
  return { order, product };
}

beforeAll(async () => {
  process.env.ADMIN_USERNAME = credentials.username;
  process.env.ADMIN_PASSWORD_HASH = credentials.passwordHash;
});

beforeEach(async () => {
  await resetThrottle();
  validToken = await signIn();
});

afterEach(async () => {
  await resetThrottle();
});

afterAll(async () => {
  if (fixtureOrderIds.length) await db.order.deleteMany({ where: { id: { in: fixtureOrderIds } } });
  if (fixtureTokenHashes.length) await db.adminSession.deleteMany({ where: { tokenHash: { in: fixtureTokenHashes } } });
  await resetThrottle();
});

describe("admin authentication persistence", () => {
  it("stores only a token hash and enforces absolute session expiry and logout revocation", async () => {
    const stored = await db.adminSession.findUniqueOrThrow({ where: { tokenHash: tokenHash(validToken) } });
    expect(stored.tokenHash).not.toContain(validToken);
    expect(await getAdminIdentity(validToken)).toMatchObject({ username: credentials.username });

    await db.adminSession.update({
      where: { tokenHash: stored.tokenHash },
      data: { createdAt: new Date(Date.now() - 2 * 24 * 60 * 60_000), expiresAt: new Date(Date.now() - 24 * 60 * 60_000) },
    });
    expect(await getAdminIdentity(validToken)).toBeNull();

    validToken = await signIn();
    await logoutAdmin(validToken);
    expect(await getAdminIdentity(validToken)).toBeNull();
  });

  it("invalidates existing sessions immediately when configured credentials rotate", async () => {
    const token = await signIn();
    const next = makeAdminTestCredentials();
    process.env.ADMIN_USERNAME = next.username;
    process.env.ADMIN_PASSWORD_HASH = next.passwordHash;
    expect(await getAdminIdentity(token)).toBeNull();
    process.env.ADMIN_USERNAME = credentials.username;
    process.env.ADMIN_PASSWORD_HASH = credentials.passwordHash;
  });

  it("persists the fifth failed attempt and rejects further attempts with a retry delay", async () => {
    await resetThrottle();
    for (let attempt = 0; attempt < 5; attempt++) {
      await expect(loginAdmin({ username: "wrong-user", password: "wrong-password" }))
        .rejects.toMatchObject({ code: "INVALID_CREDENTIALS", message: "Invalid username or password." });
    }
    const row = await db.adminLoginThrottle.findUniqueOrThrow({ where: { id: "admin-login" } });
    expect(row.attempts).toBe(5);
    expect(row.blockedUntil).not.toBeNull();
    await expect(loginAdmin({ username: credentials.username, password: credentials.password }))
      .rejects.toMatchObject({ code: "TOO_MANY_ATTEMPTS", retryAfter: expect.any(Number) });
    expect((await db.adminLoginThrottle.findUniqueOrThrow({ where: { id: "admin-login" } })).attempts).toBe(5);
  });
});

describe("admin order services", () => {
  it("requires a valid admin session before inspecting orders or validating order input", async () => {
    await expect(listAdminOrders(undefined, { page: 1, pageSize: 20 }))
      .rejects.toMatchObject({ code: "ADMIN_UNAUTHORIZED", status: 401 });
    await expect(getAdminOrder(undefined, "malformed"))
      .rejects.toMatchObject({ code: "ADMIN_UNAUTHORIZED", status: 401 });
    await expect(setAdminOrderCompletion(undefined, "malformed", "INVALID" as "PENDING"))
      .rejects.toMatchObject({ code: "ADMIN_UNAUTHORIZED", status: 401 });
  });

  it("includes UTC day boundaries, orders newest first, and returns requested empty pagination metadata", async () => {
    const lower = await makeOrder(new Date("2025-04-10T00:00:00.000Z"), "c1000000-0000-4000-8000-000000000001");
    const tiedLow = await makeOrder(new Date("2025-04-10T12:00:00.000Z"), "d2000000-0000-4000-8000-000000000001");
    const tiedHigh = await makeOrder(new Date("2025-04-10T12:00:00.000Z"), "d2000000-0000-4000-8000-000000000002");
    const upper = await makeOrder(new Date("2025-04-10T23:59:59.999Z"), "c1000000-0000-4000-8000-000000000002");
    await makeOrder(new Date("2025-04-09T23:59:59.999Z"), "c1000000-0000-4000-8000-000000000004");
    const outside = await makeOrder(new Date("2025-04-11T00:00:00.000Z"), "c1000000-0000-4000-8000-000000000003");
    const result = await listAdminOrders(validToken, parseAdminOrderFilters(new URLSearchParams("from=2025-04-10&to=2025-04-10&page=1&pageSize=1")));
    expect(result.pagination).toEqual({ page: 1, pageSize: 1, totalItems: 4, totalPages: 4 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe(upper.order.id);
    expect((await listAdminOrders(validToken, { from: "2025-04-10", to: "2025-04-10", page: 2, pageSize: 1 })).items[0].id).toBe(tiedHigh.order.id);
    expect((await listAdminOrders(validToken, { from: "2025-04-10", to: "2025-04-10", page: 3, pageSize: 1 })).items[0].id).toBe(tiedLow.order.id);
    expect((await listAdminOrders(validToken, { from: "2025-04-10", to: "2025-04-10", page: 4, pageSize: 1 })).items[0].id).toBe(lower.order.id);
    const beyondLastPage = await listAdminOrders(validToken, { from: "2025-04-10", to: "2025-04-10", page: 99, pageSize: 1 });
    expect(beyondLastPage).toMatchObject({ items: [], pagination: { page: 99, pageSize: 1, totalItems: 4, totalPages: 4 } });
    expect(await getAdminOrder(validToken, outside.order.id)).not.toBeNull();
  });

  it("changes only completion state, keeps retry timestamps stable, and never exposes private hashes", async () => {
    const { order, product } = await makeOrder(new Date());
    const beforeProduct = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    const before = await db.order.findUniqueOrThrow({ where: { id: order.id } });

    const completed = await setAdminOrderCompletion(validToken, order.id, "COMPLETED");
    expect(completed).toMatchObject({ completionStatus: "COMPLETED", checkoutStatus: "SIMULATED_CONFIRMED", totalMinor: 3674, subtotalMinor: 3674 });
    expect(completed?.completedAt).toBeTruthy();
    expect(completed).not.toHaveProperty("guestTokenHash");
    expect(completed).not.toHaveProperty("requestHash");
    expect(completed).not.toHaveProperty("idempotencyKey");
    const completedAt = completed!.completedAt;
    expect((await setAdminOrderCompletion(validToken, order.id, "COMPLETED"))?.completedAt).toBe(completedAt);

    const pending = await setAdminOrderCompletion(validToken, order.id, "PENDING");
    expect(pending).toMatchObject({ completionStatus: "PENDING", completedAt: null, totalMinor: 3674 });
    const after = await db.order.findUniqueOrThrow({ where: { id: order.id } });
    const afterProduct = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(afterProduct.stockQuantity).toBe(beforeProduct.stockQuantity);
    expect(after).toMatchObject({
      guestTokenHash: before.guestTokenHash, idempotencyKey: before.idempotencyKey, requestHash: before.requestHash,
      status: before.status, subtotalMinor: before.subtotalMinor, shippingMinor: before.shippingMinor,
      taxMinor: before.taxMinor, totalMinor: before.totalMinor, customerEmail: before.customerEmail,
    });
  });
});
