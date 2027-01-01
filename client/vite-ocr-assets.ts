import { readFileSync } from "fs";
import { createRequire } from "module";
import { gunzipSync } from "zlib";
import type { Plugin } from "vite";

const require = createRequire(import.meta.url);

/** Serves the receipt reader from our own site instead of a CDN, so it also works inside the Android app. */
export function ocrAssets(): Plugin {
  const files: Record<string, { type: string; load: () => Buffer }> = {
    "ocr/worker.min.js": {
      type: "text/javascript",
      load: () => readFileSync(require.resolve("tesseract.js/dist/worker.min.js")),
    },
    "ocr/core.wasm.js": {
      type: "text/javascript",
      load: () => readFileSync(require.resolve("tesseract.js-core/tesseract-core-simd-lstm.wasm.js")),
    },
    // Unpacked because Android's build tools unpack and rename .gz files
    "ocr/eng.traineddata": {
      type: "application/octet-stream",
      load: () => gunzipSync(readFileSync(require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"))),
    },
  };
  return {
    name: "ocr-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files[(req.url ?? "").split("?")[0].slice(1)];
        if (!file) return next();
        res.setHeader("Content-Type", file.type);
        res.end(file.load());
      });
    },
    generateBundle() {
      for (const [fileName, file] of Object.entries(files)) {
        this.emitFile({ type: "asset", fileName, source: file.load() });
      }
    },
  };
}
