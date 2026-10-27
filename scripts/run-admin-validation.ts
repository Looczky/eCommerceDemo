import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { config } from "dotenv";
import { Client } from "pg";
import { makeAdminTestCredentials } from "../tests/setup/admin-test-credentials";
import { requireTestDatabaseUrl } from "../tests/setup/test-database";

// Read only the dedicated test database connection; local admin config is never loaded.
config({ path: ".env.test", quiet: true });
const configuredTestUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const source = new URL(configuredTestUrl);
const databaseName = `adminqa_${Date.now().toString(36)}_${randomBytes(5).toString("hex")}_test`;
if (databaseName.length > 63 || !/^[a-z0-9_]+_test$/.test(databaseName)) throw new Error("Generated test database name is invalid.");

// Connect only to the configured PostgreSQL service's maintenance database and
// create a fresh database. This script never drops or resets any database.
const maintenance = new URL(source);
maintenance.pathname = "/postgres";
const client = new Client({ connectionString: maintenance.toString() });
await client.connect();
try {
  await client.query(`CREATE DATABASE "${databaseName}"`);
} finally {
  await client.end();
}

const isolatedUrl = new URL(source);
isolatedUrl.pathname = `/${databaseName}`;
const credentials = makeAdminTestCredentials();
const env = {
  ...process.env,
  TEST_DATABASE_URL: isolatedUrl.toString(),
  DATABASE_URL: isolatedUrl.toString(),
  APP_ORIGIN: "http://127.0.0.1:3100",
  ADMIN_USERNAME: credentials.username,
  ADMIN_PASSWORD_HASH: credentials.passwordHash,
  E2E_ADMIN_USERNAME: credentials.username,
  E2E_ADMIN_PASSWORD: credentials.password,
};

const setupCommands = [
  ["run", "db:deploy"],
  ["run", "db:seed"],
];
console.log(`Created isolated validation database ${databaseName}; it will be retained for inspection.`);
for (const args of setupCommands) {
  console.log(`\n> npm ${args.join(" ")}`);
  const result = spawnSync("npm", args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Database preparation failed at npm ${args.join(" ")} (exit ${result.status ?? 1}).`);
}

const validationCommands = [
  ["run", "test"],
  ["run", "test:integration"],
  ["run", "lint"],
  ["run", "typecheck"],
  ["run", "build"],
  ["run", "test:e2e"],
];

const failures: string[] = [];
for (const args of validationCommands) {
  console.log(`\n> npm ${args.join(" ")}`);
  const result = spawnSync("npm", args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    failures.push(`npm ${args.join(" ")} (exit ${result.status ?? 1})`);
  }
}
if (failures.length) {
  process.exitCode = 1;
  console.error(`\nValidation failures: ${failures.join("; ")}`);
} else console.log("\nAll validation commands completed successfully.");
