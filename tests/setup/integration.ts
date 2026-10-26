import { config } from "dotenv";
import { requireTestDatabaseUrl } from "./test-database";

config({ path: ".env.test", quiet: true });
config({ path: ".env", quiet: true });
process.env.DATABASE_URL = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
