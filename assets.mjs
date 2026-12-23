import { cpSync, mkdirSync } from "node:fs";
const out = "public/readers/";
mkdirSync(out, { recursive: true });
const copy = (path, to = path.split("/").at(-1)) =>
  cpSync("node_modules/" + path, out + to, { recursive: true });
copy("pdfjs-dist/build/pdf.worker.min.mjs");
copy("pdfjs-dist/cmaps");
copy("pdfjs-dist/standard_fonts");
copy("tesseract.js/dist/worker.min.js");
for (const name of [
  "tesseract-core-lstm.wasm.js",
  "tesseract-core-simd-lstm.wasm.js",
])
  copy("tesseract.js-core/" + name);
for (const lang of ["chi_sim", "eng"])
  copy(
    "@tesseract.js-data/" +
      lang +
      "/4.0.0_best_int/" +
      lang +
      ".traineddata.gz",
  );
