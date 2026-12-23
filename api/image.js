export const config = { runtime: "edge" };

import { checkOrigin, json } from "./_shared.js";

// Finds a freely licensed image of the paper's subject on Wikipedia /
// Wikimedia Commons, with the author and license needed to credit it.

const UA = "PaperDrop/1.0 (https://github.com/zeitgeist-hq/PaperDrop)";
const FREE = /^(cc0|public domain|pd|cc by(-sa)? \d(\.\d)?|cc by(-sa)?)/i;
// Skip biographies and portraits: the subject should be science, not a person.
const PERSONISH = /\b(born|died|\(\d{4}[–-]\d{4}\)|scientist|chemist|physicist|biologist|politician|actor|actress|singer|footballer|businessman|businesswoman|writer|engineer|professor|president|company|corporation)\b/i;

async function wiki(params) {
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params });
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(7000) });
  return res.ok ? res.json() : null;
}

function plain(html = "") {
  return html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/\s+/g, " ").trim();
}

const SKIP_FILE = /(logo|icon|symbol|ambox|question_book|commons-|wiktionary|edit-clear|padlock|flag of|crystal_clear|nuvola|folder|portal|stub|disambig|lock-)/i;
const STOP = new Set(["of", "the", "and", "in", "a", "an", "for", "on", "to", "with"]);

function words(q) {
  return q.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 1 && !STOP.has(w));
}

async function licensed(fileTitle) {
  const info = await wiki({ action: "query", prop: "imageinfo", titles: fileTitle, iiprop: "url|extmetadata|mime", iiurlwidth: "1080" });
  const ii = info?.query?.pages?.[0]?.imageinfo?.[0];
  const md = ii?.extmetadata || {};
  if (!ii || md.NonFree?.value) return null;
  if (!/^image\/(jpeg|png|gif|webp|svg\+xml)$/.test(ii.mime || "")) return null;
  const license = plain(md.LicenseShortName?.value);
  if (!FREE.test(license)) return null;
  return {
    url: ii.thumburl || ii.url,
    width: ii.thumbwidth || ii.width,
    height: ii.thumbheight || ii.height,
    credit: plain(md.Artist?.value).slice(0, 80) || "Unknown author",
    license,
    source: ii.descriptionurl,
  };
}

// Picks the best image for one Wikipedia article: its lead image if it has
// one, otherwise the article image whose file name best matches the topic.
async function imageForPage(title, qWords) {
  const page = await wiki({ action: "query", prop: "pageimages|images|description", titles: title, piprop: "name", redirects: "1", imlimit: "50" });
  const p = page?.query?.pages?.[0];
  if (!p || p.missing || PERSONISH.test(p.description || "")) return null;
  const tWords = words(p.title);
  const acronym = tWords.length > 1 ? tWords.map(w => w[0]).join("") : "";
  const candidates = [];
  if (p.pageimage) candidates.push({ file: `File:${p.pageimage}`, score: 100 });
  for (const im of p.images || []) {
    const name = im.title.toLowerCase();
    if (SKIP_FILE.test(name)) continue;
    let score = 0;
    for (const w of new Set([...tWords, ...qWords])) if (name.includes(w)) score += 2;
    if (acronym && new RegExp(`\\b${acronym}`, "i").test(name)) score += 2;
    if (/structure|diagram|model|micrograph|photo|image/.test(name)) score += 1;
    if (/\.svg$/.test(name)) score -= 1;
    if (score > 0) candidates.push({ file: im.title, score });
  }
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates.slice(0, 4)) {
    const img = await licensed(c.file);
    if (img) return { ...img, topic: p.title };
  }
  return null;
}

export async function findImage(query) {
  const qWords = words(query);
  const exact = await imageForPage(query, qWords);
  if (exact) return exact;
  // Fall back to search, but only accept articles about the same subject.
  const search = await wiki({ action: "query", list: "search", srsearch: query, srlimit: "3", srnamespace: "0" });
  for (const r of search?.query?.search || []) {
    const tWords = words(r.title);
    if (!qWords.every(w => tWords.some(t => t.startsWith(w.slice(0, 5))))) continue;
    const img = await imageForPage(r.title, qWords);
    if (img) return img;
  }
  return null;
}

// Serves a Wikimedia Commons picture from our own domain, so the browser can
// draw it into exported PNGs without cross-site limits, and the CDN caches it.
async function relay(src) {
  let u;
  try { u = new URL(src); } catch { return new Response("Bad image", { status: 400 }); }
  if (u.protocol !== "https:" || !["upload.wikimedia.org", "thumb.wikimedia.org"].includes(u.hostname)) return new Response("Bad image", { status: 400 });
  try {
    const res = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
    const type = res.headers.get("content-type") || "";
    if (!res.ok || !type.startsWith("image/")) return new Response("Image unavailable", { status: 502 });
    const len = Number(res.headers.get("content-length") || 0);
    if (len > 8_000_000) return new Response("Image too large", { status: 413 });
    return new Response(res.body, { status: 200, headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400, s-maxage=604800" } });
  } catch {
    return new Response("Image unavailable", { status: 502 });
  }
}

export default async function handler(request) {
  const origin = checkOrigin(request);
  if (origin === null) return json({ error: "Origin not allowed" }, 403);
  const params = new URL(request.url).searchParams;
  const src = params.get("src");
  if (src) return relay(src);
  const q = params.get("q") || "";
  if (!q.trim() || q.length > 80) return json({ image: null }, 200, origin);
  try {
    const image = await findImage(q.trim());
    const res = json({ image }, 200, origin);
    res.headers.set("Cache-Control", "public, s-maxage=86400");
    return res;
  } catch (err) {
    console.error("Image lookup failed", err?.message);
    return json({ image: null }, 200, origin);
  }
}
