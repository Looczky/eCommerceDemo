import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { checkedTotal } from "@/lib/server/cart";
import { parseCatalogFilters } from "@/lib/server/catalog";
import { checkoutRequestHash } from "@/lib/server/orders";
import { ApiError } from "@/lib/server/errors";
import { assertCheckoutSession, checkoutSessionMarker, createGuestToken, guestHash, isGuestToken } from "@/lib/server/guest";
import { idempotencyKey, parseCheckoutRequest, parseQuoteRequest } from "@/lib/server/validation";
import type { CheckoutRequest } from "@/contracts/checkout";

const productA = "11111111-1111-4111-8111-111111111111";
const productB = "22222222-2222-4222-8222-222222222222";

function checkout(overrides: Record<string, unknown> = {}) {
  return {
    items: [{ productId: productA, quantity: 2, expectedUnitPriceMinor: 1234 }],
    customer: { name: "  Demo Customer ", email: " Demo@Example.Test " },
    shippingAddress: { line1: "  123 Main Street ", city: " New York ", postalCode: "10001", countryCode: "US" },
    ...overrides,
  };
}

describe("catalog request parsing", () => {
  it("applies defaults and accepts prices in integer minor units", () => {
    expect(parseCatalogFilters(new URLSearchParams("q=%20mug%20&minPrice=0&maxPrice=100000"))).toEqual({
      q: "mug", category: undefined, minPrice: 0, maxPrice: 100_000,
      inStock: false, sort: "name-asc", page: 1, pageSize: 24,
    });
  });

  it.each([
    "page=1e2", "page=1.5", "page=0", "pageSize=49", "inStock=yes",
    "sort=random", "minPrice=900&maxPrice=100", "category=UPPER",
    "page=1&page=2", "unknown=true", `q=${"x".repeat(101)}`,
  ])("rejects invalid catalog query %s", (query) => {
    expect(() => parseCatalogFilters(new URLSearchParams(query))).toThrow(ApiError);
  });
});

describe("cart and checkout request validation", () => {
  it("allows an empty quote but requires a nonempty checkout", () => {
    expect(parseQuoteRequest({ items: [] })).toEqual({ items: [] });
    expect(() => parseCheckoutRequest(checkout({ items: [] }))).toThrow(ApiError);
  });

  it("normalizes UUIDs and customer/address text before persistence", () => {
    const parsed = parseCheckoutRequest(checkout({
      items: [{ productId: productA.toUpperCase(), quantity: 1, expectedUnitPriceMinor: 1 }],
      customer: { name: "  Ada Shopper  ", email: "ADA@EXAMPLE.TEST" },
    }));
    expect(parsed).toEqual({
      items: [{ productId: productA, quantity: 1, expectedUnitPriceMinor: 1 }],
      customer: { name: "Ada Shopper", email: "ada@example.test" },
      shippingAddress: { line1: "123 Main Street", line2: "", city: "New York", postalCode: "10001", countryCode: "US" },
    });
  });

  it.each([
    checkout({ totalMinor: 1 }),
    checkout({ items: [{ productId: productA, quantity: 0, expectedUnitPriceMinor: 1 }] }),
    checkout({ items: [{ productId: productA, quantity: 100, expectedUnitPriceMinor: 1 }] }),
    checkout({ items: [{ productId: productA, quantity: 1, expectedUnitPriceMinor: 100_001 }] }),
    checkout({ items: [
      { productId: productA, quantity: 1, expectedUnitPriceMinor: 1 },
      { productId: productA.toUpperCase(), quantity: 1, expectedUnitPriceMinor: 1 },
    ] }),
    checkout({ customer: { name: "", email: "ada@example.test" } }),
    checkout({ customer: { name: "Ada\nShopper", email: "ada@example.test" } }),
    checkout({ customer: { name: "Ada", email: "not-an-email" } }),
    checkout({ shippingAddress: { line1: "123 Main", city: "New York", postalCode: "1000", countryCode: "US" } }),
    checkout({ shippingAddress: { line1: "123 Main", city: "New York", postalCode: "10001", countryCode: "CA" } }),
  ])("rejects malformed or unsafe checkout input", (value) => {
    expect(() => parseCheckoutRequest(value)).toThrow(ApiError);
  });

  it("requires a UUID v4 idempotency key and canonicalizes its casing", () => {
    const key = "550e8400-e29b-41d4-a716-446655440000";
    expect(idempotencyKey(key.toUpperCase())).toBe(key);
    for (const bad of [null, "", "550e8400-e29b-11d4-a716-446655440000", "not-a-uuid"]) {
      expect(() => idempotencyKey(bad)).toThrow(ApiError);
    }
  });

  it("bounds totals to integer cents without accepting negative, fractional, or unsafe values", () => {
    expect(checkedTotal(0)).toBe(0);
    expect(checkedTotal(495_000_000)).toBe(495_000_000);
    for (const value of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1, 495_000_001]) {
      expect(() => checkedTotal(value)).toThrow(ApiError);
    }
  });
});

describe("checkout idempotency canonicalization", () => {
  let request: CheckoutRequest;
  beforeEach(() => { request = parseCheckoutRequest(checkout()) as CheckoutRequest; });

  it("ignores item array order after normalization", () => {
    const reversed = parseCheckoutRequest(checkout({
      items: [
        { productId: productB, quantity: 3, expectedUnitPriceMinor: 500 },
        { productId: productA, quantity: 2, expectedUnitPriceMinor: 1234 },
      ],
    })) as CheckoutRequest;
    const reordered = { ...reversed, items: [...reversed.items].reverse() };
    expect(checkoutRequestHash(reversed)).toBe(checkoutRequestHash(reordered));
  });

  it("distinguishes quantity, quoted price, recipient, and address changes", () => {
    const changes: CheckoutRequest[] = [
      { ...request, items: [{ ...request.items[0], quantity: 3 }] },
      { ...request, items: [{ ...request.items[0], expectedUnitPriceMinor: 1235 }] },
      { ...request, customer: { ...request.customer, name: "Someone Else" } },
      { ...request, shippingAddress: { ...request.shippingAddress, city: "Boston" } },
    ];
    for (const changed of changes) expect(checkoutRequestHash(changed)).not.toBe(checkoutRequestHash(request));
  });
});

describe("guest token validation", () => {
  it("binds browser recovery to its original guest without exposing a bearer or ownership hash", () => {
    const token = createGuestToken();
    const marker = checkoutSessionMarker(token)!;
    expect(marker).toMatch(/^[0-9a-f]{64}$/);
    expect(marker).not.toBe(guestHash(token));
    expect(isGuestToken(marker)).toBe(false);
    expect(() => assertCheckoutSession(token, marker)).not.toThrow();
    for (const other of [undefined, createGuestToken()]) {
      expect(() => assertCheckoutSession(other, marker)).toThrow(ApiError);
    }
    expect(() => assertCheckoutSession(token, "invalid-marker")).toThrow(ApiError);
  });
  it("creates 32-byte canonical tokens and stores only their SHA-256 hash", () => {
    const token = createGuestToken();
    expect(isGuestToken(token)).toBe(true);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    const hash = guestHash(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(token);
    expect(guestHash("malformed")).toBeNull();
    expect(isGuestToken(`${token}=`)).toBe(false);
  });
});
