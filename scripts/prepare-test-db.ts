import { spawnSync } from "node:child_process";
import { config } from "dotenv";
import { requireTestDatabaseUrl } from "../tests/setup/test-database";

config({ path: ".env.test", quiet: true });
config({ path: ".env", quiet: true });
const databaseUrl = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
const env = { ...process.env, DATABASE_URL: databaseUrl };

// Apply existing migrations and non-destructive upserts; never reset a database.
for (const command of ["db:deploy", "db:seed"]) {
  const result = spawnSync("npm", ["run", command], { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
