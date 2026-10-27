import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { parseAdminLogin, ADMIN_USERNAME_PATTERN } = await import("@/lib/server/admin/auth");
const { parseAdminOrderFilters } = await import("@/lib/server/admin/orders");

describe("admin request contracts", () => {
  it("accepts trimmed ASCII usernames while preserving password bytes", () => {
    expect(parseAdminLogin({ username: "  operator_1 ", password: " x y " })).toEqual({ username: "operator_1", password: " x y " });
    expect(ADMIN_USERNAME_PATTERN.test("A.a-1_")).toBe(true);
    expect(ADMIN_USERNAME_PATTERN.test("ümlaut")).toBe(false);
    expect(ADMIN_USERNAME_PATTERN.test("a".repeat(65))).toBe(false);
  });

  it.each([
    ["unknown key", { username: "admin", password: "x", extra: true }],
    ["empty password", { username: "admin", password: "" }],
    ["oversized password", { username: "admin", password: "x".repeat(257) }],
    ["invalid username", { username: "admin/name", password: "x" }],
  ])("rejects login input with %s", (_label, body) => {
    expect(() => parseAdminLogin(body)).toThrow();
  });

  it("uses UTC date-only filters and enforces pagination bounds", () => {
    expect(parseAdminOrderFilters(new URLSearchParams("from=2024-02-29&to=2024-03-01&page=2&pageSize=50")))
      .toEqual({ from: "2024-02-29", to: "2024-03-01", page: 2, pageSize: 50 });
    expect(parseAdminOrderFilters(new URLSearchParams())).toEqual({ page: 1, pageSize: 20 });
    expect(parseAdminOrderFilters(new URLSearchParams("page=10000&pageSize=1"))).toEqual({ page: 10_000, pageSize: 1 });
  });

  it.each([
    "from=2023-02-29", "to=2024-13-01", "from=0000-01-01", "to=9999-12-31",
    "from=2024-03-02&to=2024-03-01", "page=10001", "pageSize=51", "page=1&page=2",
    "extra=1", "from=2024-01-01T00%3A00%3A00Z",
  ])("rejects invalid order query %s", (query) => {
    expect(() => parseAdminOrderFilters(new URLSearchParams(query))).toThrow();
  });
});
