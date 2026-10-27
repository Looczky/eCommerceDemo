import { emitKeypressEvents } from "node:readline";
import { dirname, resolve } from "node:path";
import { hashAdminPassword } from "../src/lib/server/admin/password";
import { ensureLocalAdminDirectory, localAdminDirectory, writePrivateNewFile } from "./admin-local-files";

async function hiddenInput(prompt: string): Promise<string> {
  process.stderr.write(prompt);
  emitKeypressEvents(process.stdin);
  const previousRawMode = process.stdin.isRaw;
  process.stdin.setRawMode(true);
  process.stdin.resume();
  return new Promise((resolveInput, reject) => {
    let input = "";
    const finish = (error?: Error) => {
      process.stdin.off("keypress", onKey);
      process.stdin.setRawMode(previousRawMode ?? false);
      process.stdin.pause();
      process.stderr.write("\n");
      if (error) reject(error); else resolveInput(input);
    };
    const onKey = (characters: string | undefined, key: { name?: string; ctrl?: boolean; meta?: boolean; sequence?: string }) => {
      if (key.ctrl && key.name === "c") return finish(new Error("Cancelled."));
      if (key.name === "return" || key.name === "enter") return finish();
      if (key.name === "backspace") { input = [...input].slice(0, -1).join(""); return; }
      if (!characters || key.ctrl || key.meta || key.sequence?.startsWith("\u001b")) return;
      input += characters;
      if (input.length > 256) finish(new Error("Password is too long."));
    };
    process.stdin.on("keypress", onKey);
  });
}

async function main() {
  if (process.argv.length !== 3) throw new Error("Choose an output file: npm run admin:hash -- .local/admin-password-hash.txt");
  const output = resolve(process.cwd(), process.argv[2]);
  if (dirname(output) !== localAdminDirectory) throw new Error("Hash output must be a new file directly inside .local/.");
  await ensureLocalAdminDirectory();
  let password: string;
  if (process.stdin.isTTY) {
    password = await hiddenInput("New admin password (hidden): ");
    if (password !== await hiddenInput("Confirm password (hidden): ")) throw new Error("Passwords do not match.");
  } else {
    const chunks: Buffer[] = [];
    let length = 0;
    for await (const chunk of process.stdin) {
      const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += bytes.length;
      if (length > 1024) throw new Error("Password input is too long.");
      chunks.push(bytes);
    }
    password = Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
  }
  if (/[\r\n\u0000]/.test(password)) throw new Error("Password must be a single line without null characters.");
  const encoded = await hashAdminPassword(password);
  await writePrivateNewFile(output, `${encoded}\n`);
  console.log("Hash written to the requested ignored local file. Password and hash were not printed.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error && /^(Choose |Hash output |Passwords |Password |Use a |Cancelled\.)/.test(error.message) ? error.message : "Password hash generation failed. Output files are never overwritten.");
  process.exitCode = 1;
});
