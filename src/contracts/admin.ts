import type { Currency } from "./catalog";
import type { OrderItemDto } from "./checkout";
import type { FieldErrors } from "./errors";

export const ADMIN_COOKIE_NAME = "demo_admin";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
export const ADMIN_LOGIN_WINDOW_SECONDS = 15 * 60;
export const ADMIN_LOGIN_MAX_ATTEMPTS = 5;
export const ADMIN_DEFAULT_PAGE_SIZE = 20;
export const ADMIN_MAX_PAGE_SIZE = 50;
export const ADMIN_MAX_PAGE = 10_000;
export const ORDER_COMPLETION_STATUSES = ["PENDING", "COMPLETED"] as const;
export type OrderCompletionStatus = (typeof ORDER_COMPLETION_STATUSES)[number];

export type AdminLoginRequest = { username: string; password: string };
export type AdminIdentityDto = { username: string; expiresAt: string };
export type AdminSessionResponse = { admin: AdminIdentityDto };

/** Date-only strings use YYYY-MM-DD. Server interprets both boundaries in UTC. */
export type AdminOrderFilters = { from?: string; to?: string; page: number; pageSize: number };
export type AdminOrderSummaryDto = {
  id: string;
  createdAt: string;
  customer: { name: string; email: string };
  currency: Currency;
  totalMinor: number;
  itemCount: number;
  quantity: number;
  checkoutStatus: "SIMULATED_CONFIRMED";
  completionStatus: OrderCompletionStatus;
  completedAt: string | null;
};
export type AdminOrderDetailDto = AdminOrderSummaryDto & {
  items: OrderItemDto[];
  subtotalMinor: number;
  shippingMinor: 0;
  taxMinor: 0;
  shippingAddress: { line1: string; line2: string; city: string; postalCode: string; countryCode: "US" };
};
export type AdminOrdersResponse = {
  items: AdminOrderSummaryDto[];
  pagination: { page: number; pageSize: number; totalItems: number; totalPages: number };
};
export type AdminOrderResponse = { order: AdminOrderDetailDto };
export type AdminCompletionRequest = { completionStatus: OrderCompletionStatus };

export type AdminErrorCode = "VALIDATION_ERROR" | "FORBIDDEN" | "UNSUPPORTED_MEDIA_TYPE" | "PAYLOAD_TOO_LARGE" |
  "INTERNAL_ERROR" | "SERVICE_UNAVAILABLE" | "ADMIN_UNAUTHORIZED" | "INVALID_CREDENTIALS" |
  "TOO_MANY_ATTEMPTS" | "ORDER_NOT_FOUND";
export type AdminErrorResponse = { error: { code: AdminErrorCode; message: string; fieldErrors?: FieldErrors } };
