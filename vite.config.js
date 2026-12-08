import { defineConfig } from "vite";

export default defineConfig(async ({ command }) => ({
  plugins: command === "serve" ? [(await import("@vitejs/plugin-react-swc")).default()] : [],
  esbuild: { jsx: "automatic" },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: { three: ["three"] } } },
  },
}));
