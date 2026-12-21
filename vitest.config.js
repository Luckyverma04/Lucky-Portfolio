import { defineConfig } from "vitest/config";
import path from "node:path";

const rootDir = process.cwd();

export default defineConfig({
  root: rootDir,
  esbuild: { jsx: "automatic" },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: [path.resolve(rootDir, "vitest.setup.js")],
    include: ["src/**/*.test.{js,jsx}", "backend/src/**/*.test.js", "failover/**/*.test.js"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: [
        "node_modules/",
        "dist/",
        "coverage/",
        "scripts/",
        "*.config.*",
        "vitest.setup.js",
        "src/main.jsx",
        "src/App.jsx",
        "backend/src/index.js",
        "backend/src/app.js",
        "backend/src/db.js",
        "backend/src/env.js",
      ],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(rootDir, "src"),
      "@backend": path.resolve(rootDir, "backend/src"),
    },
  },
});