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

const SYSTEM_PROMPT = (audience) => `You turn research paper abstracts into accurate, engaging six-card social media carousels that tell a story.
Write for ${AUDIENCES[audience]}

The six cards must read like a short story, each one leading into the next:
1. cover: a scroll-stopping hook that makes people want to swipe. Tease the discovery as a surprising statement or a question; do not give away the key number.
2. context: the backstory. Why did anyone wonder about this? What was the puzzle or problem? Ground it in something people recognize.
3. methods: what the researchers actually did, as three quick stats.
4. finding: the payoff, built around the single most important result.
5. so-what: why it matters for people or the world.
6. citation: the source.
Headlines should flow as a sequence (for example "So they built a puzzle box" then "Here's what happened").

Return ONLY one JSON object, with no markdown and no backticks, in exactly this shape:
{
  "cards": [
    {"type":"cover","emoji":"<one emoji>","kicker":"<2 to 3 words such as New study or Fresh research>","headline":"<curiosity hook, max 10 words>"},
    {"type":"context","emoji":"<one emoji>","headline":"<the question or backstory, max 8 words>","text":"<two short sentences, max 34 words in total>"},
    {"type":"methods","emoji":"<one emoji>","headline":"<max 6 words>","stats":[{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"},{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"},{"icon":"<emoji>","value":"<max 14 characters>","label":"<max 5 words>"}]},
    {"type":"finding","emoji":"<one emoji>","headline":"<max 8 words>","bigStat":"<the single most important number with its unit, max 8 characters; empty string if the key result has no number>","comparison":"<max 16 words of context>"},
    {"type":"so-what","emoji":"<one emoji>","points":["<max 16 words>","<max 16 words>","<max 16 words>"]},
    {"type":"citation","emoji":"📄","authors":"<First author surname et al.>","journal":"<journal>","year":"<year>","doi":"<DOI or NA>"}
  ],
  "caption": "<ready-to-post caption, 2 to 4 short sentences in the same voice, no hashtags, no links>",
  "hashtags": ["<4 to 6 relevant hashtags without the # sign and without spaces>"],
  "facts": [{"claim":"<each number or specific factual claim that appears on the cards>","quote":"<the exact words from the abstract that support it, copied verbatim, max 30 words>"}],
  "imageQuery": "<the main physical subject of the study as an English Wikipedia article title, such as Raccoon, Leatherback sea turtle, Coral reef or Graphene. Prefer the living thing, object or place itself over an abstract concept. Must be a material, molecule, organism, organ, object, place or natural phenomenon, never a person or company. Empty string if nothing fits>"
}

Accuracy rules (most important):
- Use ONLY facts stated in the abstract or the paper details. Never invent numbers, sample sizes, durations, institutions or effects. The backstory may use widely known everyday context, but no new data.
- Every number on the cards must appear in the abstract. If the abstract gives no number for a stat, use a short honest qualitative value instead (for example "Review" or "Lab study"). If the key result has no number, leave bigStat empty and put the result itself in the finding headline.
- Every entry in facts must quote the abstract word for word.
- Keep the hook punchy but true to the finding; never claim more than the authors claim.
- Use everyday words that are still correct (for example, "rust" means iron oxide only; say "corrosion" or "oxidation" for other metals).
- For the citation card, copy authors, journal, year and DOI from the paper details when provided; use "NA" if unknown.`;

// Three Minute Thesis (3MT): one static slide plus a spoken script. The
// competition allows a single slide with no animation, judged by a
// non-specialist audience, and talks of at most three minutes.
const SYSTEM_PROMPT_3MT = `You help researchers prepare a Three Minute Thesis (3MT) talk from a paper abstract: one static slide and a spoken script, for an intelligent audience with no background in the field.

Return ONLY one JSON object, with no markdown and no backticks, in exactly this shape:
{
  "slide": {
    "title": "<curiosity-driven talk title, max 8 words, no jargon>",
    "emoji": "<one emoji for the topic>",
    "bigStat": "<the single most striking number from the abstract with its unit, max 8 characters; empty string if the abstract has no number>",
    "statLabel": "<what that number means, max 8 words; empty string if no number>",
    "takeaway": "<the one thing the audience should remember, one sentence, max 14 words>"
  },
  "script": [
    {"part":"Hook","text":"<about 50 words: open with a vivid everyday image or question, no jargon>"},
    {"part":"The problem","text":"<about 80 words: why this matters and what was not known>"},
    {"part":"What we did","text":"<about 90 words: the approach in plain language>"},
    {"part":"What we found","text":"<about 100 words: the key results, using the real numbers>"},
    {"part":"Why it matters","text":"<about 80 words: the impact, then a memorable closing line that echoes the hook>"}
  ],
  "facts": [{"claim":"<each number or specific factual claim on the slide or in the script>","quote":"<the exact words from the abstract that support it, copied verbatim, max 30 words>"}],
  "imageQuery": "<the main physical subject of the study as an English Wikipedia article title. Must be a material, molecule, organism, organ, object, place or natural phenomenon, never a person or company. Empty string if nothing fits>"
}

Rules:
- The script is spoken by the researcher in the first person plural ("we"), conversational, short sentences, 380 to 420 words in total so it fits in under three minutes.
- Use ONLY results and numbers stated in the abstract. Never invent data, sample sizes, institutions or effects. Analogies are welcome only when clearly framed as analogies.
- Keep the slide minimal: the title, one big number or image, and one takeaway. No bullet lists.
- Every entry in facts must quote the abstract word for word.`;

function parse3MT(text) {
  const raw = text.replace(/```json|```/g, "");
  const obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  const s = obj?.slide;
  if (!s || typeof s.title !== "string" || typeof s.takeaway !== "string") throw new Error("bad slide");
  if (!Array.isArray(obj.script) || obj.script.length < 3) throw new Error("bad script");
  const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
  return {
    slide: { title: str(s.title, 120), emoji: str(s.emoji, 16), bigStat: str(s.bigStat, 20), statLabel: str(s.statLabel, 100), takeaway: str(s.takeaway, 200) },
    script: obj.script.slice(0, 6).map(p => ({ part: str(p?.part, 40), text: str(p?.text, 1500) })).filter(p => p.text),
    facts: Array.isArray(obj.facts) ? obj.facts.filter(f => f && typeof f.claim === "string").slice(0, 20) : [],
    imageQuery: str(obj.imageQuery, 80),
  };
}

function cleanMeta(meta) {
  if (!meta || typeof meta !== "object") return null;
  const str = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const out = {
    title: str(meta.title, 400),
    authors: Array.isArray(meta.authors) ? meta.authors.filter(a => typeof a === "string").slice(0, 8).map(a => a.slice(0, 80)) : [],
    institutions: Array.isArray(meta.institutions) ? meta.institutions.filter(a => typeof a === "string").slice(0, 2).map(a => a.slice(0, 120)) : [],
    journal: str(meta.journal, 200),
    year: str(String(meta.year ?? ""), 4),
    doi: str(meta.doi, 200),
  };
  return out.title || out.doi ? out : null;
}

const TYPES = ["cover", "context", "methods", "finding", "so-what", "citation"];

function parseResult(text) {
  const raw = text.replace(/```json|```/g, "");
  const obj = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
  if (!obj || !Array.isArray(obj.cards) || obj.cards.length !== TYPES.length) throw new Error("bad shape");
  obj.cards.forEach((c, i) => { if (!c || c.type !== TYPES[i]) throw new Error(`bad card ${i}`); });
  const m = obj.cards[2];
  if (!Array.isArray(m.stats) || m.stats.length < 1) throw new Error("bad stats");
  m.stats = m.stats.slice(0, 3);
  if (!Array.isArray(obj.cards[4].points)) throw new Error("bad points");
  obj.cards[4].points = obj.cards[4].points.slice(0, 3);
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

  let abstract, meta, audience, format;
  try {
    ({ abstract, meta, audience, format } = await request.json());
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
  const is3MT = format === "3mt";

  const m = cleanMeta(meta);
  const details = m
    ? `Paper details:\nTitle: ${m.title || "NA"}\nAuthors: ${m.authors.join(", ") || "NA"}\nInstitutions: ${m.institutions.join("; ") || "NA"}\nJournal: ${m.journal || "NA"}\nYear: ${m.year || "NA"}\nDOI: ${m.doi || "NA"}\n\n`
    : "";
  const content = `${details}Abstract:\n${abstract.trim()}`;

  // Long outputs (like a 3MT script) can take longer than the 25 seconds an
  // Edge Function has to start answering. So the answer starts at once and
  // sends a space every few seconds until the result is ready; JSON parsers
  // ignore leading spaces, so the browser just reads the finished JSON.
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const keepAlive = setInterval(() => controller.enqueue(enc.encode(" ")), 5000);
      let payload = { error: is3MT ? "3MT generation failed" : "Card generation failed" };
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          if (is3MT) {
            payload = { talk: parse3MT(await callClaude(SYSTEM_PROMPT_3MT, content)), format: "3mt" };
          } else {
            payload = { result: parseResult(await callClaude(SYSTEM_PROMPT(audience), content)), audience };
          }
          break;
        } catch (err) {
          if (err.message === "upstream") break;
          console.error("Bad model output, attempt", attempt, err.message);
        }
      }
      clearInterval(keepAlive);
      controller.enqueue(enc.encode(JSON.stringify(payload)));
      controller.close();
    },
  });
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (origin) { headers["Access-Control-Allow-Origin"] = origin; headers["Vary"] = "Origin"; }
  return new Response(stream, { status: 200, headers });
}
