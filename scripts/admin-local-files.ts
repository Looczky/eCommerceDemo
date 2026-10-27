import { lstat, mkdir, open, unlink } from "node:fs/promises";
import { resolve } from "node:path";

export const localAdminDirectory = resolve(process.cwd(), ".local");

export async function ensureLocalAdminDirectory(): Promise<void> {
  await mkdir(localAdminDirectory, { recursive: true, mode: 0o700 });
  const info = await lstat(localAdminDirectory);
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("The local credentials directory must be a real directory.");
  if (info.mode & 0o022) throw new Error("The local credentials directory must not be writable by other users.");
}

export async function writePrivateNewFile(path: string, contents: string): Promise<void> {
  const file = await open(path, "wx", 0o600);
  try { await file.writeFile(contents, "utf8"); await file.sync(); }
  catch (error) { await file.close(); await unlink(path); throw error; }
  await file.close();
}

export async function pathExists(path: string): Promise<boolean> {
  try { await lstat(path); return true; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}
