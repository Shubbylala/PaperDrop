import { toBlob } from "html-to-image";
import JSZip from "jszip";
import { CARD_W, CARD_H } from "./Card.jsx";

const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);

// Renders each full-size card node to a 1080 x 1350 PNG file.
export async function renderCards(nodes, baseName, size = { width: CARD_W, height: CARD_H }) {
  const files = [];
  for (let i = 0; i < nodes.length; i++) {
    const opts = { width: size.width, height: size.height, pixelRatio: 1, imagePlaceholder: BLANK, fetchRequestInit: { cache: "force-cache" } };
    // Safari sometimes misses images on the first pass, so render twice.
    await withTimeout(toBlob(nodes[i], opts), 15000).catch(() => null);
    const blob = await withTimeout(toBlob(nodes[i], opts), 20000);
    files.push(new File([blob], `${baseName}-${i + 1}.png`, { type: "image/png" }));
  }
  return files;
}

export function canShareFiles(files) {
  try { return !!(navigator.canShare && navigator.canShare({ files })); } catch { return false; }
}

export async function downloadZip(files, baseName) {
  const zip = new JSZip();
  files.forEach(f => zip.file(f.name, f));
  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${baseName}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function slug(text = "paperdrop") {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "") || "paperdrop";
}
