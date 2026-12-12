import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";

// Cross-origin isolation lets ONNX Runtime use multiple threads (SharedArrayBuffer).
// Every asset is same-origin, so require-corp blocks nothing.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "src") } },
  server: { headers: isolation },
  preview: { headers: isolation },
  optimizeDeps: { exclude: ["@huggingface/transformers"] },
  worker: { format: "es" },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, "index.html"),
        riskcheck: resolve(import.meta.dirname, "riskcheck.html"),
      },
    },
  },
});
