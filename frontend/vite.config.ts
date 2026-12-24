import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** L'API : le faux serveur (`npm run faux`) par défaut, ou un vrai par un tunnel. */
const API = process.env["SOUSOUTOON_API"] ?? "http://127.0.0.1:8410";
const versApi = { target: API, changeOrigin: true };

export default defineConfig({
  plugins: [react()],
  build: { target: "es2022", assetsInlineLimit: 0, chunkSizeWarningLimit: 700 },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": versApi, "/flux": versApi, "/images": versApi, "/fixes": versApi },
  },
  test: { environment: "jsdom", include: ["src/**/*.test.{ts,tsx}"] },
});
