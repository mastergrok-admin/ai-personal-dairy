import { parseReceipt, type DetectedExpense } from "@diary/shared";

const MAX_SIDE = 1600;

/** Smaller and greyscale: faster to read, and more accurate on phone photos. */
async function prepare(file: File): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d")!;
  context.filter = "grayscale(1) contrast(1.3)";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Reads a photographed bill on this device; the photo is never uploaded.
 * The reader is about 7 MB and loads the first time it is used.
 */
export async function readReceipt(file: File): Promise<DetectedExpense | null> {
  const { createWorker, OEM } = await import("tesseract.js");
  const base = `${window.location.origin}/ocr`;
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${base}/worker.min.js`,
    corePath: `${base}/core.wasm.js`,
    langPath: base,
    gzip: false,
    workerBlobURL: false,
  });
  try {
    const { data } = await worker.recognize(await prepare(file));
    return parseReceipt(data.text);
  } finally {
    await worker.terminate();
  }
}
