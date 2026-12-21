// Shared helpers for PaperDrop's API routes. Files starting with "_" are not
// deployed as routes on Vercel.

export function allowedOrigins() {
  // Comma-separated list, e.g. "https://paperdrop.vercel.app,https://www.yourdomain.com"
  const list = (process.env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
  if (process.env.VERCEL_URL) list.push(`https://${process.env.VERCEL_URL}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) list.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
  if (process.env.VERCEL_BRANCH_URL) list.push(`https://${process.env.VERCEL_BRANCH_URL}`);
  return list;
}

// Returns the request's Origin if it may call us, "" for same-origin/no-origin
// requests, or null if a foreign website is calling.
export function checkOrigin(request) {
  const origin = request.headers.get("origin") || "";
  if (!origin) return "";
  const isLocal = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  if (allowedOrigins().includes(origin)) return origin;
  if (isLocal && process.env.VERCEL_ENV !== "production") return origin;
  // Same host as this deployment (covers every alias Vercel assigns).
  try {
    if (new URL(origin).host === new URL(request.url).host) return origin;
  } catch {}
  return null;
}

export function json(data, status, origin) {
  const headers = { "Content-Type": "application/json", "Vary": "Origin" };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}

export function preflight(origin) {
  return new Response(null, {
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin",
    },
  });
}
