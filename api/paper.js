export const config = { runtime: "edge" };

import { checkOrigin, json, preflight } from "./_shared.js";

// Turns a paper link or identifier into title, authors, journal, year, DOI and
// abstract, using free scholarly databases: OpenAlex, Crossref, Semantic
// Scholar and arXiv, with the publisher's own page as a last resort.

const MAX_INPUT = 500;
const MAX_ABSTRACT = 5000;
const UA = "PaperDrop/1.0 (https://github.com/zeitgeist-hq/PaperDrop)";

// ---------- identifier parsing ----------

function cleanDoi(raw) {
  let d = decodeURIComponent(raw).trim();
  d = d.replace(/[?#].*$/, "");
  d = d.replace(/\/(full|abstract|pdf|epdf|html|fulltext|meta|suppl.*)$/i, "");
  d = d.replace(/\.(pdf|full|abstract|html)$/i, "");
  d = d.replace(/[.,;:)\]}>'"]+$/, "");
  if (/^10\.1101\//.test(d)) d = d.replace(/v\d+$/i, ""); // bioRxiv/medRxiv versions
  return d;
}

export function parseInput(input) {
  const s = input.trim();
  let m;
  if ((m = s.match(/arxiv\.org\/(?:abs|pdf|html)\/([a-z\-]+(?:\.[A-Z]{2})?\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?/i)))
    return { kind: "arxiv", id: m[1] };
  if ((m = s.match(/^(?:arxiv:)?\s*(\d{4}\.\d{4,5})(?:v\d+)?$/i))) return { kind: "arxiv", id: m[1] };
  if ((m = s.match(/(?:pubmed\.ncbi\.nlm\.nih\.gov\/|pmid:?\s*)(\d{5,9})/i))) return { kind: "pmid", id: m[1] };
  if ((m = s.match(/(PMC\d{5,9})/i))) return { kind: "pmcid", id: m[1].toUpperCase() };
  if ((m = s.match(/10\.\d{4,9}\/[^\s"<>]+/))) return { kind: "doi", id: cleanDoi(m[0]) };
  if ((m = s.match(/sciencedirect\.com\/science\/article\/(?:abs\/)?pii\/([A-Z0-9]{10,20})/i))) return { kind: "pii", id: m[1].toUpperCase() };
  if ((m = s.match(/nature\.com\/articles\/([a-z0-9\-]+)/i))) return { kind: "doi", id: `10.1038/${m[1]}` };
  if ((m = s.match(/pubs\.rsc\.org\/[a-z]{2}\/content\/article(?:landing|html|pdf)\/\d{4}\/[a-z]+\/([a-z0-9]+)/i))) return { kind: "doi", id: `10.1039/${m[1].toLowerCase()}` };
  if (/^https:\/\//i.test(s)) return { kind: "url", id: s };
  return null;
}

// ---------- helpers ----------

async function getJson(url, ms = 8000) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
  if (!res.ok) return null;
  return res.json();
}

async function getText(url, ms = 8000, maxBytes = 1_500_000) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml,application/xml" },
    redirect: "follow",
    signal: AbortSignal.timeout(ms),
  });
  if (!res.ok || !res.body) return null;
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    chunks.push(value);
    if (size > maxBytes) { reader.cancel(); break; }
  }
  return new TextDecoder().decode(concat(chunks));
}

function concat(chunks) {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

function stripTags(s) {
  return decodeEntities(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function cleanAbstract(s) {
  if (!s) return "";
  let a = stripTags(s);
  a = a.replace(/^(abstract|summary)\s*[:.]?\s*/i, "");
  return a.slice(0, MAX_ABSTRACT);
}

function fromInvertedIndex(idx) {
  if (!idx) return "";
  const words = [];
  for (const [word, positions] of Object.entries(idx)) for (const p of positions) words[p] = word;
  return words.filter(Boolean).join(" ");
}

// ---------- sources ----------

// The institution most of the authors share (ties go to the first author's),
// which is what a reader would call "a study from X".
function leadInstitutions(authorships = []) {
  const count = new Map();
  authorships.forEach((a, ai) => {
    const seen = new Set();
    for (const inst of a?.institutions || []) {
      const n = inst?.display_name;
      if (!n || seen.has(n)) continue;
      seen.add(n);
      const c = count.get(n) || { n, k: 0, first: ai };
      c.k++;
      count.set(n, c);
    }
  });
  return [...count.values()].sort((x, y) => y.k - x.k || x.first - y.first).slice(0, 2).map(c => c.n);
}

async function openAlex(key) {
  const mail = process.env.OPENALEX_MAILTO ? `?mailto=${encodeURIComponent(process.env.OPENALEX_MAILTO)}` : "";
  const w = await getJson(`https://api.openalex.org/works/${key}${mail}`).catch(() => null);
  if (!w || !w.id) return null;
  return {
    title: w.title || w.display_name || "",
    authors: (w.authorships || []).map(a => a.author?.display_name).filter(Boolean),
    institutions: leadInstitutions(w.authorships),
    journal: w.primary_location?.source?.display_name || "",
    year: w.publication_year ? String(w.publication_year) : "",
    doi: (w.doi || "").replace(/^https?:\/\/doi\.org\//i, ""),
    abstract: cleanAbstract(fromInvertedIndex(w.abstract_inverted_index)),
    url: w.primary_location?.landing_page_url || (w.doi || ""),
    openAccess: Boolean(w.open_access?.is_oa),
    source: "OpenAlex",
  };
}

async function crossref(doi) {
  const r = await getJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`).catch(() => null);
  const w = r?.message;
  if (!w) return null;
  return {
    title: (w.title || [])[0] || "",
    authors: (w.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean),
    journal: (w["container-title"] || [])[0] || "",
    year: String(w.issued?.["date-parts"]?.[0]?.[0] || ""),
    doi: w.DOI || doi,
    abstract: cleanAbstract(w.abstract || ""),
    url: w.URL || `https://doi.org/${doi}`,
    source: "Crossref",
  };
}

// Europe PMC holds PubMed abstracts, including many publishers that keep
// abstracts out of OpenAlex and Crossref.
async function europePmc(query) {
  const r = await getJson(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(query)}&resultType=core&format=json&pageSize=1`).catch(() => null);
  const w = r?.resultList?.result?.[0];
  if (!w) return null;
  return {
    title: stripTags(w.title || "").replace(/\.$/, ""),
    authors: (w.authorList?.author || []).map(a => a.fullName).filter(Boolean),
    journal: w.journalInfo?.journal?.title || "",
    year: String(w.pubYear || ""),
    doi: w.doi || "",
    abstract: cleanAbstract(w.abstractText || ""),
    url: w.doi ? `https://doi.org/${w.doi}` : "",
    source: "Europe PMC",
  };
}

async function crossrefByPii(pii) {
  const r = await getJson(`https://api.crossref.org/works?filter=alternative-id:${encodeURIComponent(pii)}&rows=1`).catch(() => null);
  return r?.message?.items?.[0]?.DOI || "";
}

async function semanticScholar(key) {
  const fields = "title,abstract,authors,venue,year,externalIds,url,tldr";
  const w = await getJson(`https://api.semanticscholar.org/graph/v1/paper/${encodeURIComponent(key)}?fields=${fields}`).catch(() => null);
  if (!w || !w.title) return null;
  return {
    title: w.title,
    authors: (w.authors || []).map(a => a.name).filter(Boolean),
    journal: w.venue || "",
    year: w.year ? String(w.year) : "",
    doi: w.externalIds?.DOI || "",
    abstract: cleanAbstract(w.abstract || ""),
    url: w.url || "",
    source: "Semantic Scholar",
  };
}

async function arxiv(id) {
  const xml = await getText(`https://export.arxiv.org/api/query?id_list=${encodeURIComponent(id)}`).catch(() => null);
  if (!xml) return null;
  const entry = (xml.match(/<entry>([\s\S]*?)<\/entry>/) || [])[1];
  if (!entry) return null;
  const tag = t => stripTags((entry.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1] || "");
  const title = tag("title");
  if (!title || /^error$/i.test(title)) return null;
  return {
    title,
    authors: [...entry.matchAll(/<name>([\s\S]*?)<\/name>/g)].map(x => stripTags(x[1])),
    journal: "arXiv",
    year: tag("published").slice(0, 4),
    doi: `10.48550/arXiv.${id}`,
    abstract: cleanAbstract(tag("summary")),
    url: `https://arxiv.org/abs/${id}`,
    openAccess: true,
    source: "arXiv",
  };
}

// Reads the standard citation meta tags that most publisher pages include.
async function publisherPage(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const html = await getText(u.toString()).catch(() => null);
  if (!html) return null;
  const metas = {};
  for (const tagMatch of html.matchAll(/<meta\s[^>]*>/gi)) {
    const t = tagMatch[0];
    const name = (t.match(/(?:name|property)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const content = (t.match(/content\s*=\s*["']([^"']*)["']/i) || [])[1];
    if (!name || content == null) continue;
    const k = name.toLowerCase();
    (metas[k] ||= []).push(decodeEntities(content));
  }
  const first = (...keys) => { for (const k of keys) if (metas[k]?.[0]) return metas[k][0].trim(); return ""; };
  const doiRaw = first("citation_doi", "dc.identifier", "prism.doi", "dc.identifier.doi");
  const doiMatch = doiRaw.match(/10\.\d{4,9}\/\S+/);
  return {
    title: first("citation_title", "dc.title", "og:title"),
    authors: (metas["citation_author"] || metas["dc.creator"] || []).slice(0, 30),
    journal: first("citation_journal_title", "citation_conference_title", "prism.publicationname", "og:site_name"),
    year: (first("citation_publication_date", "citation_date", "dc.date").match(/\d{4}/) || [""])[0],
    doi: doiMatch ? cleanDoi(doiMatch[0]) : "",
    abstract: cleanAbstract(first("citation_abstract", "dc.description", "description", "og:description")),
    url: u.toString(),
    source: "publisher page",
  };
}

// ---------- resolution ----------

function merge(base, extra) {
  if (!base) return extra;
  if (!extra) return base;
  const out = { ...base };
  for (const k of ["title", "journal", "year", "doi", "url"]) if (!out[k] && extra[k]) out[k] = extra[k];
  if ((!out.authors || !out.authors.length) && extra.authors?.length) out.authors = extra.authors;
  if ((!out.institutions || !out.institutions.length) && extra.institutions?.length) out.institutions = extra.institutions;
  if (!out.abstract && extra.abstract) { out.abstract = extra.abstract; out.source = `${out.source} + ${extra.source}`; }
  return out;
}

async function resolveDoi(doi) {
  let p = await openAlex(`doi:${doi}`);
  if (!p?.abstract) p = merge(p, await crossref(doi));
  if (!p?.abstract) p = merge(p, await europePmc(`DOI:"${doi}"`));
  if (!p?.abstract) p = merge(p, await semanticScholar(`DOI:${doi}`));
  if (!p?.abstract) p = merge(p, await publisherPage(`https://doi.org/${doi}`));
  if (p && !p.doi) p.doi = doi;
  return p;
}

export async function resolve(parsed) {
  switch (parsed.kind) {
    case "doi":
      return resolveDoi(parsed.id);
    case "arxiv": {
      let p = await arxiv(parsed.id);
      if (!p?.abstract) p = merge(p, await openAlex(`doi:10.48550/arXiv.${parsed.id}`));
      return p;
    }
    case "pmid":
    case "pmcid": {
      let p = await openAlex(`${parsed.kind}:${parsed.id}`);
      const s2key = parsed.kind === "pmid" ? `PMID:${parsed.id}` : `PMCID:${parsed.id.replace(/^PMC/, "")}`;
      if (!p?.abstract) p = merge(p, await europePmc(parsed.kind === "pmid" ? `EXT_ID:${parsed.id} AND SRC:MED` : `PMCID:${parsed.id}`));
      if (!p?.abstract) p = merge(p, await semanticScholar(s2key));
      if (!p?.abstract && p?.doi) p = merge(p, await crossref(p.doi));
      return p;
    }
    case "pii": {
      const doi = await crossrefByPii(parsed.id);
      return doi ? resolveDoi(doi) : null;
    }
    case "url": {
      const page = await publisherPage(parsed.id);
      if (page?.doi) return merge(await resolveDoi(page.doi), page);
      return page && (page.title || page.abstract) ? page : null;
    }
  }
  return null;
}

export default async function handler(request) {
  const origin = checkOrigin(request);
  if (origin === null) return json({ error: "Origin not allowed" }, 403);
  if (request.method === "OPTIONS") return preflight(origin);
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, origin);

  let input;
  try {
    ({ input } = await request.json());
  } catch {
    return json({ error: "Invalid JSON" }, 400, origin);
  }
  if (typeof input !== "string" || !input.trim() || input.length > MAX_INPUT) {
    return json({ error: "Paste a paper link, DOI, arXiv ID or PubMed ID" }, 400, origin);
  }

  const parsed = parseInput(input);
  if (!parsed) return json({ error: "That doesn't look like a paper link or DOI" }, 400, origin);

  try {
    const paper = await resolve(parsed);
    if (!paper || !paper.title) {
      return json({ error: "Couldn't find that paper. Check the link, or paste the abstract instead." }, 404, origin);
    }
    paper.authors = (paper.authors || []).slice(0, 30);
    return json({ paper }, 200, origin);
  } catch (err) {
    console.error("Paper lookup failed", parsed.kind, err?.message);
    return json({ error: "Lookup failed. Try again, or paste the abstract instead." }, 502, origin);
  }
}
