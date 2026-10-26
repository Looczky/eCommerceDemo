import { describe, expect, it } from "vitest";
import { requireTestDatabaseUrl } from "../setup/test-database";

describe("test database isolation", () => {
  it.each([undefined, "postgresql://localhost/ecommerce_demo", "https://localhost/demo_test", "postgresql://localhost/test"]) (
    "refuses unsafe or missing target %s", (value) => {
      expect(() => requireTestDatabaseUrl(value)).toThrow();
    },
  );
  it("accepts a separately named PostgreSQL test database", () => {
    const url = "postgresql://localhost/ecommerce_demo_test";
    expect(requireTestDatabaseUrl(url)).toBe(url);
  });
});
