import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["**/*.db.test.ts", "**/node_modules/**", "**/dist/**"],
  },
});
