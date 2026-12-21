// Checks every number on the cards against the abstract, and every source
// quote the model gave against the abstract text.

const WORDNUM = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1000000, dozen: 12,
  single: 1, double: 2, twice: 2, triple: 3, half: 0.5,
};

function normNum(s) {
  const n = Number(String(s).replace(/,/g, ""));
  return Number.isFinite(n) ? String(n) : String(s);
}

export function numbersIn(text = "") {
  return [...String(text).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m => normNum(m[0]));
}

function abstractNumbers(abstract, extra = []) {
  const set = new Set(numbersIn(abstract));
  const lower = abstract.toLowerCase();
  for (const [w, n] of Object.entries(WORDNUM)) {
    if (new RegExp(`\\b${w}\\b`).test(lower)) set.add(String(n));
  }
  for (const e of extra) for (const n of numbersIn(e)) set.add(n);
  return set;
}

export function cardText(card) {
  switch (card.type) {
    case "hook": return [card.headline, card.subtext];
    case "cover": return [card.headline];
    case "context": return [card.headline, card.text];
    case "methods": return [card.headline, ...(card.stats || []).flatMap(s => [s.value, s.label])];
    case "finding": return [card.headline, card.bigStat, card.comparison];
    case "so-what": return [...(card.points || [])];
    case "3mt": return [card.title, card.bigStat, card.statLabel, card.takeaway];
    case "script": return (card.parts || []).map(p => p.text);
    default: return [];
  }
}

const norm = s => String(s || "").toLowerCase().replace(/[‐-―−]/g, "-").replace(/[^a-z0-9%.\- ]+/g, " ").replace(/\s+/g, " ").trim();

function quoteStatus(quote, abstract) {
  const q = norm(quote);
  if (!q) return "missing";
  const a = norm(abstract);
  if (a.includes(q)) return "exact";
  const qWords = q.split(" ");
  const aWords = new Set(a.split(" "));
  const hit = qWords.filter(w => aWords.has(w)).length;
  return hit / qWords.length >= 0.85 ? "close" : "missing";
}

export function factCheck(cards, abstract, facts = [], meta = {}) {
  const known = abstractNumbers(abstract || "", [meta.year]);
  const perCard = cards.map(card => {
    const numbers = [...new Set(cardText(card).flatMap(t => numbersIn(t)))].map(n => ({ value: n, ok: known.has(n) }));
    return { numbers, allOk: numbers.every(n => n.ok) };
  });
  const all = perCard.flatMap(c => c.numbers);
  const checkedFacts = (facts || []).map(f => ({ claim: f.claim, quote: f.quote || "", status: quoteStatus(f.quote, abstract || "") }));
  return {
    perCard,
    totalNumbers: all.length,
    unverified: [...new Set(all.filter(n => !n.ok).map(n => n.value))],
    facts: checkedFacts,
    ok: all.every(n => n.ok) && checkedFacts.every(f => f.status !== "missing"),
  };
}
