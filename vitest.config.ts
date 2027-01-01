import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react-swc";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    // Dieselbe Schranke wie im Bau (vite.config.ts, schnittSchranke): Tests laden die Bibliothek unverändert.
    env: { POLYGON_CLIPPING_MAX_SWEEPLINE_SEGMENTS: "20000" },
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
