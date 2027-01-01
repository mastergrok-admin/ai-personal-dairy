import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { ocrAssets } from "./vite-ocr-assets";

export default defineConfig(({ mode }) => ({
  plugins: [react(), ocrAssets()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: mode !== "android", // would only add size to the APK
  },
}));
