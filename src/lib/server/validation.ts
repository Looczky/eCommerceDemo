import "server-only";
import type { CartItem } from "@/contracts/cart";
import type { CheckoutRequest } from "@/contracts/checkout";
import { MAX_ADDRESS_LINE_LENGTH, MAX_CART_LINES, MAX_CITY_LENGTH, MAX_CUSTOMER_NAME_LENGTH, MAX_EMAIL_LENGTH, MAX_QUANTITY, MAX_UNIT_PRICE_MINOR, MIN_QUANTITY, MIN_UNIT_PRICE_MINOR } from "@/contracts/limits";
import { invalid } from "./errors";

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function object(value: unknown, keys: readonly string[], path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(path, "Must be an object.");
  const result = value as Record<string, unknown>;
  for (const key of Object.keys(result)) if (!keys.includes(key)) invalid(path ? `${path}.${key}` : key, "Unknown field.");
  return result;
}

export function integer(value: unknown, min: number, max: number, path: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) invalid(path, `Must be an integer from ${min} through ${max}.`);
  return value;
}

export function uuid(value: unknown, path: string): string {
  if (typeof value !== "string" || !UUID_PATTERN.test(value)) invalid(path, "Must be a UUID.");
  return value.toLowerCase();
}

export function idempotencyKey(value: string | null): string {
  if (!value || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) invalid("Idempotency-Key", "A UUID v4 idempotency key is required.");
  return value.toLowerCase();
}

function text(value: unknown, min: number, max: number, path: string): string {
  if (typeof value !== "string") invalid(path, "Must be text.");
  if (/[\u0000-\u001f\u007f]/.test(value)) invalid(path, "Control characters are not allowed.");
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) invalid(path, `Must contain ${min}–${max} characters.`);
  return normalized;
}

function items(value: unknown, checkout: boolean): Array<CartItem & { expectedUnitPriceMinor?: number }> {
  if (!Array.isArray(value) || value.length > MAX_CART_LINES || (checkout && value.length === 0)) invalid("items", `Provide ${checkout ? "1" : "0"}–${MAX_CART_LINES} products.`);
  const ids = new Set<string>();
  return value.map((entry, index) => {
    const path = `items.${index}`;
    const row = object(entry, checkout ? ["productId", "quantity", "expectedUnitPriceMinor"] : ["productId", "quantity"], path);
    const productId = uuid(row.productId, `${path}.productId`);
    if (ids.has(productId)) invalid(`${path}.productId`, "Duplicate product IDs are not allowed.");
    ids.add(productId);
    const quantity = integer(row.quantity, MIN_QUANTITY, MAX_QUANTITY, `${path}.quantity`);
    return checkout ? { productId, quantity, expectedUnitPriceMinor: integer(row.expectedUnitPriceMinor, MIN_UNIT_PRICE_MINOR, MAX_UNIT_PRICE_MINOR, `${path}.expectedUnitPriceMinor`) } : { productId, quantity };
  });
}

export function parseQuoteRequest(value: unknown): { items: CartItem[] } {
  const body = object(value, ["items"], "");
  return { items: items(body.items, false) };
}

export function parseCheckoutRequest(value: unknown): CheckoutRequest {
  const body = object(value, ["items", "customer", "shippingAddress"], "");
  const parsedItems = items(body.items, true).map((item) => ({ ...item, expectedUnitPriceMinor: item.expectedUnitPriceMinor! }));
  const customer = object(body.customer, ["name", "email"], "customer");
  const address = object(body.shippingAddress, ["line1", "line2", "city", "postalCode", "countryCode"], "shippingAddress");
  const name = text(customer.name, 1, MAX_CUSTOMER_NAME_LENGTH, "customer.name");
  const email = text(customer.email, 3, MAX_EMAIL_LENGTH, "customer.email").toLowerCase();
  const at = email.lastIndexOf("@");
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (at < 1 || at > 64 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) || local.startsWith(".") || local.endsWith(".") || local.includes("..") || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(domain) || domain.split(".").some((label) => label.length > 63)) invalid("customer.email", "Enter a valid email address.");
  const line1 = text(address.line1, 1, MAX_ADDRESS_LINE_LENGTH, "shippingAddress.line1");
  const line2 = address.line2 === undefined ? "" : text(address.line2, 0, MAX_ADDRESS_LINE_LENGTH, "shippingAddress.line2");
  const city = text(address.city, 1, MAX_CITY_LENGTH, "shippingAddress.city");
  const postalCode = text(address.postalCode, 5, 10, "shippingAddress.postalCode");
  if (!/^\d{5}(?:-\d{4})?$/.test(postalCode)) invalid("shippingAddress.postalCode", "Enter a five-digit ZIP or ZIP+4.");
  if (address.countryCode !== "US") invalid("shippingAddress.countryCode", "Demo shipping is available only in the US.");
  return { items: parsedItems, customer: { name, email }, shippingAddress: { line1, line2, city, postalCode, countryCode: "US" } };
}

export function assertNoQuery(params: URLSearchParams): void {
  if (params.size) invalid([...params.keys()][0], "This endpoint does not accept query parameters.");
}
