// Runs on Node (not Edge) because the Blob SDK needs Node modules.

import { put, head } from "@vercel/blob";
import { checkOrigin, json, preflight } from "./_shared.js";

// Saves a generated carousel so it can be opened at a short link: /c/<id>.
// Only PaperDrop's own fields are kept, every string is length-capped, and
// the whole document must stay small.

const MAX_BYTES = 40_000;
const ID = /^[A-Za-z0-9]{8}$/;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");

function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map(b => ALPHABET[b % ALPHABET.length]).join("");
}

function cleanCard(c) {
  if (!c || typeof c !== "object") return null;
  const out = { type: str(c.type, 20), emoji: str(c.emoji, 16) };
  for (const k of ["headline", "subtext", "text", "kicker", "institution", "bigStat", "comparison", "authors", "journal", "year", "doi", "title"]) {
    if (c[k] != null) out[k] = str(String(c[k]), 400);
  }
  if (Array.isArray(c.stats)) out.stats = c.stats.slice(0, 3).map(s => ({ icon: str(s?.icon, 16), value: str(s?.value, 60), label: str(s?.label, 80) }));
  if (Array.isArray(c.points)) out.points = c.points.slice(0, 3).map(p => str(p, 300));
  return out;
}

function cleanDoc(d) {
  const cards = Array.isArray(d?.cards) ? d.cards.slice(0, 6).map(cleanCard) : [];
  const layouts = [
    ["cover", "context", "methods", "finding", "so-what", "citation"],
    ["hook", "methods", "finding", "so-what", "citation"], // links made before the story format
  ];
  if (!layouts.some(t => t.length === cards.length && cards.every((c, i) => c && c.type === t[i]))) return null;
  const img = d.image && typeof d.image === "object" ? d.image : null;
  const okImg = img && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(img.url || "");
  return {
    v: 1,
    created: new Date().toISOString(),
    audience: ["public", "students", "scientists"].includes(d.audience) ? d.audience : "public",
    cards,
    caption: str(d.caption, 1200),
    hashtags: Array.isArray(d.hashtags) ? d.hashtags.slice(0, 8).map(h => str(h, 40).replace(/[^A-Za-z0-9_]/g, "")) : [],
    facts: Array.isArray(d.facts) ? d.facts.slice(0, 20).map(f => ({ claim: str(f?.claim, 200), quote: str(f?.quote, 400) })) : [],
    abstract: str(d.abstract, 5000),
    paper: d.paper ? { title: str(d.paper.title, 400), doi: str(d.paper.doi, 200), url: str(d.paper.url, 500), year: str(String(d.paper.year ?? ""), 4) } : null,
    image: okImg ? { url: str(img.url, 600), credit: str(img.credit, 120), license: str(img.license, 60), source: str(img.source, 600), topic: str(img.topic, 120) } : null,
  };
}

async function handler(request) {
  const origin = checkOrigin(request);
  if (origin === null) return json({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") return preflight(origin);

  if (request.method === "GET") {
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!ID.test(id)) return json({ error: "Bad link" }, 400, origin);
    try {
      const meta = await head(`c/${id}.json`);
      const res = await fetch(meta.url);
      if (!res.ok) return json({ error: "Not found" }, 404, origin);
      const out = json({ carousel: await res.json() }, 200, origin);
      out.headers.set("Cache-Control", "public, s-maxage=3600");
      return out;
    } catch {
      return json({ error: "Not found" }, 404, origin);
    }
  }

  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);
  const body = await request.text();
  if (body.length > MAX_BYTES * 2) return json({ error: "Too large" }, 413, origin);
  let doc;
  try { doc = cleanDoc(JSON.parse(body)); } catch { doc = null; }
  if (!doc) return json({ error: "Invalid carousel" }, 400, origin);
  const data = JSON.stringify(doc);
  if (data.length > MAX_BYTES) return json({ error: "Too large" }, 413, origin);

  try {
    const id = newId();
    await put(`c/${id}.json`, data, { access: "public", addRandomSuffix: false, contentType: "application/json" });
    return json({ id }, 200, origin);
  } catch (err) {
    console.error("Share save failed", err?.message);
    return json({ error: "Couldn't create a link" }, 500, origin);
  }
}

export const GET = handler;
export const POST = handler;
export const OPTIONS = handler;
