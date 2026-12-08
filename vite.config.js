import { defineConfig } from "vite";

export default defineConfig(async ({ command }) => ({
  plugins: command === "serve" ? [(await import("@vitejs/plugin-react-swc")).default()] : [],
  esbuild: { jsx: "automatic" },
  server: {
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: { output: { manualChunks: { three: ["three"] } } },
  },
}));
