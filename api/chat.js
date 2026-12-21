export const config = { runtime: "edge" };

// The prompt, model and limits live here on the server, so nobody can use
// this endpoint (and your API key) for anything except PaperDrop cards.
const MODEL = process.env.PAPERDROP_MODEL || "claude-sonnet-4-20250514";
const MAX_TOKENS = 1000;
const MAX_ABSTRACT_CHARS = 5000;

const SYSTEM_PROMPT = `You convert journal abstracts into Gen Z social media carousels. Return ONLY valid JSON array of exactly 5 objects. No markdown, no backticks.
[
  {"type":"hook","emoji":"<emoji>","label":"THE FINDING","headline":"<punchy hook max 10 words>","subtext":"<1 sentence max 20 words>","bg":"linear-gradient(135deg,#7c3aed,#4f46e5)"},
  {"type":"methods","emoji":"<emoji>","label":"THE STUDY","headline":"How they tested it","stats":[{"icon":"<emoji>","value":"<stat>","label":"<3 words>"},{"icon":"<emoji>","value":"<stat>","label":"<3 words>"},{"icon":"<emoji>","value":"<stat>","label":"<3 words>"}],"bg":"linear-gradient(135deg,#c026d3,#db2777)"},
  {"type":"finding","emoji":"<emoji>","label":"KEY DATA","headline":"<short phrase>","bigStat":"<key number or %>","comparison":"<10 words of context>","bg":"linear-gradient(135deg,#e11d48,#ea580c)"},
  {"type":"so-what","emoji":"<emoji>","label":"WHY IT MATTERS","points":["<12 words>","<12 words>","<12 words>"],"bg":"linear-gradient(135deg,#d97706,#ca8a04)","dark":true},
  {"type":"citation","emoji":"<emoji>","label":"THE SOURCE","authors":"<Last et al Year>","journal":"<Journal>","doi":"<DOI or NA>","bg":"linear-gradient(135deg,#0d9488,#0891b2)"}
]`;

function allowedOrigins() {
  // Comma-separated list, e.g. "https://paperdrop.vercel.app,https://www.yourdomain.com"
  const list = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) list.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  return list;
}

function json(data, status, origin) {
  const headers = { "Content-Type": "application/json", "Vary": "Origin" };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}

export default async function handler(request) {
  const origin = request.headers.get("origin") || "";
  const allowed = allowedOrigins();
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const originOk = !origin || allowed.includes(origin) || (isLocal && process.env.VERCEL_ENV !== "production");
  // Browsers always send Origin on cross-site POSTs, so a foreign site is refused here.
  if (!originOk) return json({ error: "Origin not allowed" }, 403);

  if (request.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": origin,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Vary": "Origin",
      },
    });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  let abstract;
  try {
    ({ abstract } = await request.json());
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }
  if (typeof abstract !== "string" || !abstract.trim()) {
    return json({ error: "Send an abstract" }, 400, origin);
  }
  if (abstract.length > MAX_ABSTRACT_CHARS) {
    return json({ error: `Abstract is too long (max ${MAX_ABSTRACT_CHARS} characters)` }, 413, origin);
  }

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
        messages: [{ role: "user", content: `Convert this abstract: ${abstract.trim()}` }],
      }),
    });
    const data = await response.json();
    if (!response.ok) {
      // Logged for the owner in Vercel's runtime logs; never sent to the browser.
      console.error("Anthropic API error", response.status, data?.error?.type, data?.error?.message);
      return json({ error: "Card generation failed" }, 502, origin);
    }
    return json({ content: data.content }, 200, origin);
  } catch (err) {
    console.error("PaperDrop request failed", err?.message);
    return json({ error: "Card generation failed" }, 500, origin);
  }
}
