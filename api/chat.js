export const config = { runtime: "edge" };

import { checkOrigin, json, preflight } from "./_shared.js";

// The prompt, model and limits live here on the server, so nobody can use
// this endpoint (and your API key) for anything except PaperDrop carousels.
const MODEL = process.env.PAPERDROP_MODEL || "claude-haiku-5-5";
const MAX_TOKENS = 6000; // room for the model's thinking plus the full JSON
const MAX_ABSTRACT_CHARS = 5000;

const AUDIENCES = {
  public: "the curious general public with no science background. Use plain everyday words and no jargon, explain why it matters in daily life, and keep it playful but never misleading.",
  students: "university students. Be clear and lively, briefly define any key term you use, and connect the result to ideas they meet in class.",
  scientists: "fellow researchers in nearby fields. Precise technical terms are fine. Focus on what is new, how it was done and the key result, with no hype.",
};

const SYSTEM_PROMPT = (audience) => `You turn research paper abstracts into accurate, engaging five-card social media carousels.
Write for ${AUDIENCES[audience]}

Return ONLY one JSON object, with no markdown and no backticks, in exactly this shape:
{
  "cards": [
    {"type":"hook","emoji":"<one emoji>","headline":"<punchy hook, max 9 words>","subtext":"<one sentence, max 22 words>"},
    {"type":"methods","emoji":"<one emoji>","headline":"<max 6 words, for example How they tested it>","stats":[{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"},{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"},{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"}]},
    {"type":"finding","emoji":"<one emoji>","headline":"<max 8 words>","bigStat":"<the single most important number with its unit, max 8 characters; if the abstract has no number, 1 or 2 short words>","comparison":"<max 16 words of context>"},
    {"type":"so-what","emoji":"<one emoji>","points":["<max 16 words>","<max 16 words>","<max 16 words>"]},
    {"type":"citation","emoji":"📄","authors":"<First author surname et al.>","journal":"<journal>","year":"<year>","doi":"<DOI or NA>"}
  ],
  "caption": "<ready-to-post caption, 2 to 4 short sentences in the same voice, no hashtags, no links>",
  "hashtags": ["<5 to 7 relevant hashtags without the # sign and without spaces>"],
  "facts": [{"claim":"<each number or specific factual claim that appears on the cards>","quote":"<the exact words from the abstract that support it, copied verbatim, max 30 words>"}],
  "imageQuery": "<the main physical subject of the study as an English Wikipedia article title, such as Covalent organic framework, Hippocampus, Graphene or Coral reef. Must be a material, molecule, organism, organ, object, place or natural phenomenon, never a person or company. Empty string if nothing fits>"
}

Accuracy rules (most important):
- Use ONLY facts stated in the abstract or the paper details. Never invent numbers, sample sizes, durations, institutions or effects.
- Every number on the cards must appear in the abstract. If the abstract gives no number for a stat or the bigStat, use a short honest qualitative value instead (for example "Review" or "Lab study").
- Every entry in facts must quote the abstract word for word.
- Keep the hook punchy but true to the finding; never claim more than the authors claim.
- For the citation card, copy authors, journal, year and DOI from the paper details when provided; use "NA" if unknown.`;

function cleanMeta(meta) {
  if (!meta || typeof meta !== "object") return null;
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const out = {
    title: str(meta.title, 400),
    authors: Array.isArray(meta.authors) ? meta.authors.filter(a => typeof a === "string").slice(0, 8).map(a => a.slice(0, 80)) : [],
    journal: str(meta.journal, 200),
    year: str(String(meta.year ?? ""), 4),
    doi: str(meta.doi, 200),
  };
  return out.title || out.doi ? out : null;
}

const TYPES = ["hook", "methods", "finding", "so-what", "citation"];

function parseResult(text) {
  const raw = text.replace(/```json|```/g, "");
  const obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  if (!obj || !Array.isArray(obj.cards) || obj.cards.length !== 5) throw new Error("bad shape");
  obj.cards.forEach((c, i) => { if (!c || c.type !== TYPES[i]) throw new Error(`bad card ${i}`); });
  const m = obj.cards[1];
  if (!Array.isArray(m.stats) || m.stats.length < 1) throw new Error("bad stats");
  m.stats = m.stats.slice(0, 3);
  if (!Array.isArray(obj.cards[3].points)) throw new Error("bad points");
  obj.cards[3].points = obj.cards[3].points.slice(0, 3);
  obj.caption = typeof obj.caption === "string" ? obj.caption : "";
  obj.hashtags = Array.isArray(obj.hashtags) ? obj.hashtags.filter(h => typeof h === "string").map(h => h.replace(/[#\s]/g, "")).filter(Boolean).slice(0, 8) : [];
  obj.facts = Array.isArray(obj.facts) ? obj.facts.filter(f => f && typeof f.claim === "string").slice(0, 20) : [];
  obj.imageQuery = typeof obj.imageQuery === "string" ? obj.imageQuery.slice(0, 80) : "";
  return obj;
}

async function callClaude(system, content) {
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system, messages: [{ role: "user", content }] }),
  });
  const data = await response.json();
  if (!response.ok) {
    // Logged for the owner in Vercel's runtime logs; never sent to the browser.
    console.error("Anthropic API error", response.status, data?.error?.type, data?.error?.message);
    throw new Error("upstream");
  }
  if (data.stop_reason === "max_tokens") console.error("Output hit max_tokens", data.usage);
  return (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
}

export default async function handler(request) {
  const origin = checkOrigin(request);
  // Browsers always send Origin on cross-site POSTs, so a foreign site is refused here.
  if (origin === null) return json({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") return preflight(origin);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  let abstract, meta, audience;
  try {
    ({ abstract, meta, audience } = await request.json());
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }
  if (typeof abstract !== "string" || !abstract.trim()) {
    return json({ error: "Send an abstract" }, 400, origin);
  }
  if (abstract.length > MAX_ABSTRACT_CHARS) {
    return json({ error: `Abstract is too long (max ${MAX_ABSTRACT_CHARS} characters)` }, 413, origin);
  }
  if (!AUDIENCES[audience]) audience = "public";

  const m = cleanMeta(meta);
  const details = m
    ? `Paper details:\nTitle: ${m.title || "NA"}\nAuthors: ${m.authors.join(", ") || "NA"}\nJournal: ${m.journal || "NA"}\nYear: ${m.year || "NA"}\nDOI: ${m.doi || "NA"}\n\n`
    : "";
  const content = `${details}Abstract:\n${abstract.trim()}`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const text = await callClaude(SYSTEM_PROMPT(audience), content);
      const result = parseResult(text);
      return json({ result, audience }, 200, origin);
    } catch (err) {
      if (err.message === "upstream") break;
      console.error("Bad model output, attempt", attempt, err.message);
    }
  }
  return json({ error: "Card generation failed" }, 502, origin);
}
