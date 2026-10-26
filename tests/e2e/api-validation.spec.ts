import { expect, test } from "@playwright/test";

const origin = "http://127.0.0.1:3100";

test("order endpoint enforces idempotency, shape, field, and country validation before persistence", async ({ request }) => {
  const session = await request.post("/api/session", { headers: { Origin: origin }, data: {} });
  expect(session.status()).toBe(204);
  const products = await (await request.get("/api/products?inStock=true&pageSize=1")).json();
  const item = products.items[0];
  const valid = {
    items: [{ productId: item.id, quantity: 1, expectedUnitPriceMinor: item.unitPriceMinor }],
    customer: { name: "QA Browser", email: "qa-browser@example.test" },
    shippingAddress: { line1: "1 QA Street", city: "New York", postalCode: "10001", countryCode: "US" },
  };
  const post = (body: unknown, key = "550e8400-e29b-41d4-a716-446655440000") => request.post("/api/orders", {
    headers: { Origin: origin, "Idempotency-Key": key }, data: body,
  });
  for (const [body, key, field] of [
    [valid, "not-a-uuid", "Idempotency-Key"],
    [{ ...valid, unexpected: true }, "550e8400-e29b-41d4-a716-446655440001", "unexpected"],
    [{ ...valid, customer: { ...valid.customer, email: "invalid" } }, "550e8400-e29b-41d4-a716-446655440002", "customer.email"],
    [{ ...valid, shippingAddress: { ...valid.shippingAddress, postalCode: "1000" } }, "550e8400-e29b-41d4-a716-446655440003", "shippingAddress.postalCode"],
    [{ ...valid, shippingAddress: { ...valid.shippingAddress, countryCode: "CA" } }, "550e8400-e29b-41d4-a716-446655440004", "shippingAddress.countryCode"],
    [{ ...valid, items: [{ ...valid.items[0], quantity: 0 }] }, "550e8400-e29b-41d4-a716-446655440005", "items.0.quantity"],
    [{ ...valid, items: [valid.items[0], valid.items[0]] }, "550e8400-e29b-41d4-a716-446655440006", "items.1.productId"],
  ] as Array<[unknown, string, string]>) {
    const response = await post(body, key);
    expect(response.status(), `${field} should be rejected`).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe("VALIDATION_ERROR");
    if (field !== "Idempotency-Key") expect(json.error.fieldErrors[field]).toBeDefined();
  }
  const wrongContentType = await request.post("/api/orders", {
    headers: { Origin: origin, "Idempotency-Key": "550e8400-e29b-41d4-a716-446655440007", "Content-Type": "text/plain" }, data: "{}",
  });
  expect(wrongContentType.status()).toBe(415);
  expect((await wrongContentType.json()).error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
});
