export const config = { runtime: "edge" };

import { checkOrigin, json, preflight } from "./_shared.js";

// The prompt, model and limits live here on the server, so nobody can use
// this endpoint (and your API key) for anything except PaperDrop cards.
const MODEL = process.env.PAPERDROP_MODEL || "claude-haiku-5-5";
const MAX_TOKENS = 4000; // room for the model's thinking plus the five cards
const MAX_ABSTRACT_CHARS = 5000;

const SYSTEM_PROMPT = `You convert journal abstracts into Gen Z social media carousels. Return ONLY valid JSON array of exactly 5 objects. No markdown, no backticks.
[
  {"type":"hook","emoji":"<emoji>","label":"THE FINDING","headline":"<punchy hook max 10 words>","subtext":"<1 sentence max 20 words>","bg":"linear-gradient(135deg,#7c3aed,#4f46e5)"},
  {"type":"methods","emoji":"<emoji>","label":"THE STUDY","headline":"How they tested it","stats":[{"icon":"<emoji>","value":"<stat>","label":"<3 words>"},{"icon":"<emoji>","value":"<stat>","label":"<3 words>"},{"icon":"<emoji>","value":"<stat>","label":"<3 words>"}],"bg":"linear-gradient(135deg,#c026d3,#db2777)"},
  {"type":"finding","emoji":"<emoji>","label":"KEY DATA","headline":"<short phrase>","bigStat":"<key number or %>","comparison":"<10 words of context>","bg":"linear-gradient(135deg,#e11d48,#ea580c)"},
  {"type":"so-what","emoji":"<emoji>","label":"WHY IT MATTERS","points":["<12 words>","<12 words>","<12 words>"],"bg":"linear-gradient(135deg,#d97706,#ca8a04)","dark":true},
  {"type":"citation","emoji":"<emoji>","label":"THE SOURCE","authors":"<Last et al Year>","journal":"<Journal>","doi":"<DOI or NA>","bg":"linear-gradient(135deg,#0d9488,#0891b2)"}
]

Accuracy rules (most important):
- Use ONLY facts stated in the abstract or the paper details. Never invent numbers, sample sizes, durations, institutions or effects.
- If the abstract gives no number for a stat or bigStat, use a short honest qualitative value instead (for example "New method" or "Lab study").
- Keep the hook punchy but true to the finding; no exaggeration beyond what the authors claim.
- For the citation card, copy authors, journal, year and DOI from the paper details when provided; otherwise from the abstract; use "NA" if unknown.`;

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

export default async function handler(request) {
  const origin = checkOrigin(request);
  // Browsers always send Origin on cross-site POSTs, so a foreign site is refused here.
  if (origin === null) return json({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") return preflight(origin);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  let abstract, meta;
  try {
    ({ abstract, meta } = await request.json());
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }
  if (typeof abstract !== "string" || !abstract.trim()) {
    return json({ error: "Send an abstract" }, 400, origin);
  }
  if (abstract.length > MAX_ABSTRACT_CHARS) {
    return json({ error: `Abstract is too long (max ${MAX_ABSTRACT_CHARS} characters)` }, 413, origin);
  }

  const m = cleanMeta(meta);
  const details = m
    ? `Paper details:\nTitle: ${m.title || "NA"}\nAuthors: ${m.authors.join(", ") || "NA"}\nJournal: ${m.journal || "NA"}\nYear: ${m.year || "NA"}\nDOI: ${m.doi || "NA"}\n\n`
    : "";

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: `${details}Convert this abstract: ${abstract.trim()}` }],
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      // Logged for the owner in Vercel's runtime logs; never sent to the browser.
      console.error("Anthropic API error", response.status, data?.error?.type, data?.error?.message);
      return json({ error: "Card generation failed" }, 502, origin);
    }
    if (data.stop_reason === "max_tokens") console.error("Card output hit max_tokens", data.usage);
    // Only pass the visible text back to the browser.
    const content = (data.content || []).filter(b => b.type === "text").map(b => ({ type: "text", text: b.text }));
    return json({ content }, 200, origin);
  } catch (err) {
    console.error("PaperDrop request failed", err?.message);
    return json({ error: "Card generation failed" }, 500, origin);
  }
}
