import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

const aliases = { "@": fileURLToPath(new URL("./src", import.meta.url)) };

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [react()],
        resolve: { alias: aliases },
        test: {
          name: "unit",
          environment: "jsdom",
          setupFiles: ["./tests/setup/unit.ts"],
          include: ["tests/unit/**/*.test.{ts,tsx}"],
        },
      },
      {
        resolve: { alias: { ...aliases, "server-only": fileURLToPath(new URL("./tests/setup/server-only.ts", import.meta.url)) } },
        test: {
          name: "integration",
          environment: "node",
          setupFiles: ["./tests/setup/integration.ts"],
          include: ["tests/integration/**/*.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
