import { randomBytes } from "node:crypto";
import { lstat, open, readFile, rename, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { parse } from "dotenv";
import { ADMIN_HASH_PATTERN, hashAdminPassword } from "../src/lib/server/admin/password";
import { ensureLocalAdminDirectory, localAdminDirectory, pathExists, writePrivateNewFile } from "./admin-local-files";

const credentialPath = resolve(localAdminDirectory, "admin-credentials.txt");
const envPath = resolve(process.cwd(), ".env");
const temporaryEnvPath = resolve(process.cwd(), ".env.admin-setup.tmp");

async function existingConfiguration(): Promise<boolean> {
  const sources: Array<{ name: string; values: Record<string, string | undefined> }> = [{ name: "process environment", values: process.env }];
  for (const name of [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local", ".env.test", ".env.test.local"]) {
    const path = resolve(process.cwd(), name);
    if (!(await pathExists(path))) continue;
    const info = await lstat(path);
    if (info.isSymbolicLink() || !info.isFile()) throw new Error(`Refusing unexpected environment file type: ${name}.`);
    sources.push({ name, values: parse(await readFile(path)) });
  }
  let configured = false;
  for (const source of sources) {
    const hasUsername = Object.hasOwn(source.values, "ADMIN_USERNAME");
    const hasHash = Object.hasOwn(source.values, "ADMIN_PASSWORD_HASH");
    if (!hasUsername && !hasHash) continue;
    const username = source.values.ADMIN_USERNAME;
    const hash = source.values.ADMIN_PASSWORD_HASH;
    if (!username || !/^[A-Za-z0-9_.-]{1,64}$/.test(username) || !hash || !ADMIN_HASH_PATTERN.test(hash)) {
      throw new Error(`Existing partial or incompatible admin configuration in ${source.name}; no credentials were overwritten.`);
    }
    configured = true;
  }
  return configured;
}

async function main() {
  await ensureLocalAdminDirectory();
  const lockPath = resolve(localAdminDirectory, "admin-setup.lock");
  const lock = await open(lockPath, "wx", 0o600);
  let wroteCredentials = false;
  let wroteTemporaryEnv = false;
  let committed = false;
  try {
    if (await existingConfiguration()) {
      console.log("Admin configuration already exists. No credentials or environment settings were changed.");
      if (await pathExists(credentialPath)) console.log("Local credentials file: .local/admin-credentials.txt");
      return;
    }
    if (await pathExists(credentialPath)) throw new Error("A local credential file already exists; refusing to overwrite it.");
    const originalEnv = await pathExists(envPath) ? await readFile(envPath, "utf8") : "";
    const password = randomBytes(32).toString("base64url");
    const hash = await hashAdminPassword(password);
    // Check again after expensive hash work, before preparing any files.
    if (await existingConfiguration()) throw new Error("Admin configuration appeared during setup; no credentials were overwritten.");
    const content = `Local e-commerce demo admin credentials\nKeep this file private. Never commit or share it.\n\nUsername: admin\nPassword: ${password}\n\nPanel: /admin\n`;
    await writePrivateNewFile(credentialPath, content);
    wroteCredentials = true;
    const separator = originalEnv && !originalEnv.endsWith("\n") ? "\n" : "";
    await writePrivateNewFile(temporaryEnvPath, `${originalEnv}${separator}\n# Local admin configuration; generated without changing existing settings.\nADMIN_USERNAME="admin"\nADMIN_PASSWORD_HASH="${hash}"\n`);
    wroteTemporaryEnv = true;
    const latestEnv = await pathExists(envPath) ? await readFile(envPath, "utf8") : "";
    if (latestEnv !== originalEnv) throw new Error("Environment changed during setup; refusing to replace concurrent edits.");
    await rename(temporaryEnvPath, envPath);
    wroteTemporaryEnv = false;
    committed = true;
    console.log("Local admin configured. Credentials were not printed.");
    console.log("Read .local/admin-credentials.txt privately, then restart the Next.js server and open /admin.");
  } finally {
    if (wroteTemporaryEnv) await unlink(temporaryEnvPath);
    if (wroteCredentials && !committed) await unlink(credentialPath);
    await lock.close();
    await unlink(lockPath);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error && /^(Existing |A local |Admin configuration |Environment changed |Refusing |The local )/.test(error.message) ? error.message : "Admin setup failed safely. Check file permissions or an existing setup lock; no existing credentials were overwritten.");
  process.exitCode = 1;
});
