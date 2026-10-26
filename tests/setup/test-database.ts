export function requireTestDatabaseUrl(value: string | undefined): string {
  if (!value) throw new Error("TEST_DATABASE_URL is required; never falls back to DATABASE_URL.");
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !/^\/[a-zA-Z0-9_]+_test$/.test(url.pathname)) {
    throw new Error("Integration tests require a PostgreSQL database name ending in _test.");
  }
  return value;
}
