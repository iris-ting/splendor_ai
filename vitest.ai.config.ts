import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tests-ai/**/*.ts",
      "tests-ai-e2e/**/*.ts"
    ],
    timeout: 120000,
    hookTimeout: 120000,
    threads: false, //
  },
});
