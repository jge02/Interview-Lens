// Only the extracted text leaves this browser, when the user confirms a new profile.
import { unzipSync, strFromU8 } from "fflate";
function word(bytes: Uint8Array) {
  const main = "word/document.xml";
  const file = unzipSync(bytes, {
    filter: (f) => f.name === main && f.originalSize <= 8000000,
  })[main];
  if (!file) throw new Error("无法读取 DOCX 正文，请粘贴简历文本。");
  const xml = new DOMParser().parseFromString(
    strFromU8(file),
    "application/xml",
  );
  return Array.from(xml.getElementsByTagNameNS("*", "p"))
    .map((p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"))
        .map((t) => t.textContent)
        .join(""),
    )
    .join("\n");
}
export async function readResume(file: File, report: (msg: string) => void) {
  if (file.size > 12 * 1024 * 1024) throw Error("请使用 12 MB 以内的文件。");
  const ext = file.name.split(".").pop()?.toLowerCase();
  const base = location.origin + "/readers/";
  let worker: import("tesseract.js").Worker | undefined;
  async function ocr(canvas: HTMLCanvasElement) {
    report("正在识别图片文字，首次加载可能需要一些时间…");
    if (!worker) {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("chi_sim+eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base,
        langPath: base,
        workerBlobURL: false,
      });
    }
    return (await worker.recognize(canvas)).data.text;
  }
  try {
    if (["txt","md","srt","vtt","csv","tsv","json"].includes(ext||"")){
      const bytes=new Uint8Array(await file.arrayBuffer())
      if(bytes[0]===255&&bytes[1]===254)return new TextDecoder("utf-16le").decode(bytes)
      if(bytes[0]===254&&bytes[1]===255)return new TextDecoder("utf-16be").decode(bytes)
      try{return new TextDecoder("utf-8",{fatal:true}).decode(bytes)}
      catch{return new TextDecoder("gb18030",{fatal:true}).decode(bytes)}
    }
    if (ext === "docx") return word(new Uint8Array(await file.arrayBuffer()));
    if (["jpg", "jpeg", "png", "webp"].includes(ext || "")) {
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      const scale = Math.min(2, 2400 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.close();
      return await ocr(canvas);
    }
    if (ext !== "pdf")
      throw Error("请上传文本、字幕、PDF、DOCX 或图片。");
    const pdf = await import("pdfjs-dist");
    pdf.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
    const doc = await pdf.getDocument({
      data: await file.arrayBuffer(),
      isEvalSupported: false,
      cMapUrl: base + "cmaps/",
      cMapPacked: true,
      standardFontDataUrl: base + "standard_fonts/",
    }).promise;
    try {
      if (doc.numPages > 12) throw Error("简历超过 12 页，请只上传相关部分。");
      const result: string[] = [];
      for (let n = 1; n <= doc.numPages; n++) {
        report("正在读取第 " + n + " / " + doc.numPages + " 页…");
        const page = await doc.getPage(n);
        const content = await page.getTextContent();
        let text = "",
          y = 0, right = 0;
        for (const it of content.items) {
          if (!("str" in it)) continue;
          if (Math.abs(it.transform[5] - y) > 4 && !text.endsWith("\n")) text += "\n";
          // A font change can split a single word. Keep real gaps between columns.
          const gap=it.transform[4]-right;
          if(text&&!/\s$/.test(text)&&it.str&&!/^\s/.test(it.str)&&gap>0.7)
            text+=gap>10?"  ":" ";
          y = it.transform[5];
          right=it.transform[4]+it.width;
          text += (it.str===" "&&it.width>10?"  ":it.str) + (it.hasEOL ? "\n" : "");
        }
        if (text.trim().length < 12) {
          const c = document.createElement("canvas");
          const { height, width } = page.getViewport({ scale: 1 });
          const view = page.getViewport({
            scale: Math.min(3, 2300 / Math.max(height, width)),
          });
          c.width = view.width;
          c.height = view.height;
          await page.render({
            canvasContext: c.getContext("2d")!,
            viewport: view,
          }).promise;
          text = (await ocr(c)).trim() || text;
        }
        result.push(text);
        page.cleanup();
      }
      return result.join("\n");
    } finally {
      await doc.destroy();
    }
  } finally {
    await worker?.terminate();
  }
}
