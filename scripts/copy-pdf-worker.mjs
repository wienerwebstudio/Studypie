// Kopiert den PDF.js-Worker nach public/, damit er im Browser unter /pdf.worker.min.mjs
// erreichbar ist (läuft automatisch nach `npm install`).
import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);

try {
  const source = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs");
  const targetDir = path.join(process.cwd(), "public");
  await mkdir(targetDir, { recursive: true });
  await copyFile(source, path.join(targetDir, "pdf.worker.min.mjs"));
} catch (error) {
  console.warn("[studypie] PDF-Worker konnte nicht kopiert werden:", error instanceof Error ? error.message : error);
}
