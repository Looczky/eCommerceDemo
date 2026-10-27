import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { ADMIN_DEFAULT_PAGE_SIZE, ADMIN_MAX_PAGE, ADMIN_MAX_PAGE_SIZE, ORDER_COMPLETION_STATUSES, type AdminOrderDetailDto, type AdminOrderFilters, type AdminOrderSummaryDto, type AdminOrdersResponse, type OrderCompletionStatus } from "@/contracts/admin";
import { getDb } from "@/lib/db";
import { UUID_PATTERN } from "@/lib/server/validation";
import { requireAdminSession } from "./auth";
import { invalidAdmin } from "./errors";

const include = { items: { orderBy: { productId: "asc" as const } } };
type OrderRow = Prisma.OrderGetPayload<{ include: typeof include }>;

function dateOnly(value: string, field: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number(value.slice(0, 4)) < 1 || Number(value.slice(0, 4)) > 9998) invalidAdmin(field, "Use a valid UTC date in YYYY-MM-DD format.");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) invalidAdmin(field, "Use a real calendar date.");
  return date;
}

export function parseAdminOrderFilters(params: URLSearchParams): AdminOrderFilters {
  for (const key of params.keys()) {
    if (!["from", "to", "page", "pageSize"].includes(key)) invalidAdmin(key, "Unknown query parameter.");
    if (params.getAll(key).length !== 1) invalidAdmin(key, "Query parameter must appear once.");
  }
  const numeric = (key: string, fallback: number, max: number): number => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < 1 || value > max) invalidAdmin(key, `Must be an integer from 1 through ${max}.`);
    return value;
  };
  const from = params.get("from") ?? undefined;
  const to = params.get("to") ?? undefined;
  if (from !== undefined) dateOnly(from, "from");
  if (to !== undefined) dateOnly(to, "to");
  if (from && to && from > to) invalidAdmin("to", "End date must be on or after the start date.");
  return { from, to, page: numeric("page", 1, ADMIN_MAX_PAGE), pageSize: numeric("pageSize", ADMIN_DEFAULT_PAGE_SIZE, ADMIN_MAX_PAGE_SIZE) };
}

function checkedFilters(filters: AdminOrderFilters): AdminOrderFilters {
  const query = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) });
  if (filters.from !== undefined) query.set("from", filters.from);
  if (filters.to !== undefined) query.set("to", filters.to);
  return parseAdminOrderFilters(query);
}

function summary(order: OrderRow): AdminOrderSummaryDto {
  return { id: order.id, createdAt: order.createdAt.toISOString(), customer: { name: order.customerName, email: order.customerEmail }, currency: "USD", totalMinor: order.totalMinor,
    itemCount: order.items.length, quantity: order.items.reduce((sum, item) => sum + item.quantity, 0), checkoutStatus: "SIMULATED_CONFIRMED", completionStatus: order.completionStatus, completedAt: order.completedAt?.toISOString() ?? null };
}

function detail(order: OrderRow): AdminOrderDetailDto {
  return { ...summary(order), items: order.items.map((item) => ({ productId: item.productId, productName: item.productName, sku: item.sku, quantity: item.quantity, unitPriceMinor: item.unitPriceMinor, lineTotalMinor: item.lineTotalMinor })),
    subtotalMinor: order.subtotalMinor, shippingMinor: 0, taxMinor: 0,
    shippingAddress: { line1: order.shippingLine1, line2: order.shippingLine2, city: order.shippingCity, postalCode: order.shippingPostalCode, countryCode: "US" } };
}

export async function listAdminOrders(rawToken: string | undefined, filters: AdminOrderFilters): Promise<AdminOrdersResponse> {
  await requireAdminSession(rawToken);
  const safe = checkedFilters(filters);
  const upper = safe.to ? dateOnly(safe.to, "to") : undefined;
  if (upper) upper.setUTCDate(upper.getUTCDate() + 1);
  const where: Prisma.OrderWhereInput = { createdAt: { gte: safe.from ? dateOnly(safe.from, "from") : undefined, lt: upper } };
  const db = getDb();
  const [totalItems, rows] = await db.$transaction([
    db.order.count({ where }),
    db.order.findMany({ where, include, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (safe.page - 1) * safe.pageSize, take: safe.pageSize }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return { items: rows.map(summary), pagination: { page: safe.page, pageSize: safe.pageSize, totalItems, totalPages: Math.ceil(totalItems / safe.pageSize) } };
}

export async function getAdminOrder(rawToken: string | undefined, orderId: string): Promise<AdminOrderDetailDto | null> {
  await requireAdminSession(rawToken);
  if (!UUID_PATTERN.test(orderId)) return null;
  const order = await getDb().order.findUnique({ where: { id: orderId.toLowerCase() }, include });
  return order ? detail(order) : null;
}

export async function setAdminOrderCompletion(rawToken: string | undefined, orderId: string, status: OrderCompletionStatus): Promise<AdminOrderDetailDto | null> {
  await requireAdminSession(rawToken);
  if (!ORDER_COMPLETION_STATUSES.includes(status)) invalidAdmin("completionStatus", "Choose Pending or Completed.");
  if (!UUID_PATTERN.test(orderId)) return null;
  return getDb().$transaction(async (tx) => {
    // Same-target retries preserve their original completion timestamp.
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Order" WHERE "id" = ${orderId.toLowerCase()}::uuid FOR UPDATE`;
    if (!rows.length) return null;
    const current = await tx.order.findUniqueOrThrow({ where: { id: orderId.toLowerCase() }, include });
    if (current.completionStatus === status) return detail(current);
    const order = await tx.order.update({ where: { id: current.id }, data: { completionStatus: status, completedAt: status === "COMPLETED" ? new Date() : null }, include });
    return detail(order);
  });
}
