import { useEffect, useMemo, useRef, useState } from "react";
import { CardView, CARD_W, CARD_H } from "./Card.jsx";
import { factCheck } from "./factcheck.js";
import { renderCards, canShareFiles, downloadZip, slug } from "./exportImages.js";
import ThreeMTView from "./ThreeMT.jsx";

const SAMPLE = {
  cards: [
    { type: "cover", emoji: "🧠", kicker: "New study", headline: "What one bad week of sleep does to your memory", institution: "Example University", journal: "Sample Journal", year: "2024" },
    { type: "context", emoji: "🌙", headline: "We all cut sleep when life gets busy", text: "But does a few short nights really change how well we remember things? Researchers wanted a clear answer." },
    { type: "methods", emoji: "🔬", headline: "So they put it to the test", stats: [{ icon: "👥", value: "120", label: "Adults in the trial" }, { icon: "🛏️", value: "5 hours", label: "Sleep per night" }, { icon: "📅", value: "7 nights", label: "Of restricted sleep" }] },
    { type: "finding", emoji: "📉", headline: "Word-pair recall dropped by", bigStat: "23%", comparison: "compared with people sleeping 8 hours" },
    { type: "so-what", emoji: "⚡", points: ["Skimping on sleep weakens how memories get stored", "The effect showed up in just one week", "Two nights of good sleep restored recall"] },
    { type: "citation", emoji: "📄", title: "Example paper: sleep restriction and memory", authors: "Example et al.", journal: "Sample Journal", year: "2024", doi: "" },
  ],
  caption: "",
  hashtags: [],
  facts: [],
};

const AUDIENCES = [
  { id: "public", label: "General public" },
  { id: "students", label: "Students" },
  { id: "scientists", label: "Scientists" },
];
const LABELS = { cover: "Cover", context: "Story", hook: "Hook", methods: "Study", finding: "Finding", "so-what": "So what", citation: "Source" };
const INSTAGRAM = "https://www.instagram.com/paperdrop.app/";

function InstagramIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

const ui = {
  label: { fontSize: 10, fontWeight: 900, letterSpacing: "0.2em", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", display: "block", marginBottom: 10 },
  input: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: "13px 14px", fontSize: 14, color: "rgba(255,255,255,0.85)", outline: "none", fontFamily: "inherit", boxSizing: "border-box" },
  ghostBtn: { padding: "11px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.8)", fontWeight: 700, fontSize: 13, cursor: "pointer" },
  primaryBtn: { padding: "13px 16px", borderRadius: 14, border: "none", background: "linear-gradient(135deg,#7c3aed,#db2777)", color: "white", fontWeight: 800, fontSize: 14, cursor: "pointer" },
  panel: { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: 16 },
};

function Dots() {
  return (
    <span style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: "#c4b5fd", display: "inline-block", animation: "pdBounce 0.9s infinite", animationDelay: `${i * 0.15}s` }} />
      ))}
      <style>{`@keyframes pdBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}`}</style>
    </span>
  );
}

function useWidth() {
  const [w, setW] = useState(typeof window !== "undefined" ? window.innerWidth : 1024);
  useEffect(() => {
    const on = () => setW(window.innerWidth);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return w;
}

function Preview({ cards, image, check, active, setActive }) {
  const vw = useWidth();
  const width = Math.min(420, vw - 40);
  const scale = width / CARD_W;
  const touch = useRef(null);
  const go = d => setActive(a => Math.max(0, Math.min(cards.length - 1, a + d)));
  return (
    <div>
      <div
        onTouchStart={e => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          if (touch.current == null) return;
          const dx = e.changedTouches[0].clientX - touch.current;
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
        style={{ width, height: CARD_H * scale, borderRadius: 22, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.6)", position: "relative", margin: "0 auto" }}>
        <div style={{ width: CARD_W, height: CARD_H, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <CardView card={cards[active]} index={active} total={cards.length} image={image} checked={check?.perCard?.[active]?.numbers?.length > 0 && check.perCard[active].allOk} />
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14, marginTop: 14 }}>
        <button onClick={() => go(-1)} disabled={active === 0} style={{ ...ui.ghostBtn, opacity: active === 0 ? 0.35 : 1 }}>← Back</button>
        <span style={{ fontSize: 12, color: "rgba(255,255,255,0.4)", fontWeight: 700 }}>{active + 1} / {cards.length} · swipe</span>
        <button onClick={() => go(1)} disabled={active === cards.length - 1} style={{ ...ui.ghostBtn, opacity: active === cards.length - 1 ? 0.35 : 1 }}>Next →</button>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 12, maxWidth: width, marginLeft: "auto", marginRight: "auto" }}>
        {cards.map(c => LABELS[c.type] || c.type).map((l, i) => (
          <button key={i} onClick={() => setActive(i)} style={{ flex: 1, padding: "8px 0", borderRadius: 10, fontSize: 11, fontWeight: 700, border: "none", cursor: "pointer", background: active === i ? "linear-gradient(135deg,#7c3aed,#db2777)" : "rgba(255,255,255,0.06)", color: active === i ? "white" : "rgba(255,255,255,0.4)" }}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function FactPanel({ check }) {
  const [open, setOpen] = useState(false);
  if (!check) return null;
  const good = check.unverified.length === 0;
  const missingQuotes = check.facts.filter(f => f.status === "missing").length;
  return (
    <div style={{ ...ui.panel, borderColor: good && !missingQuotes ? "rgba(52,211,153,0.35)" : "rgba(251,191,36,0.4)" }}>
      <button onClick={() => setOpen(o => !o)} style={{ background: "none", border: "none", padding: 0, color: "inherit", cursor: "pointer", width: "100%", textAlign: "left" }}>
        <div style={{ fontWeight: 800, fontSize: 14, color: good ? "#6ee7b7" : "#fbbf24" }}>
          {check.totalNumbers === 0
            ? "✓ No numbers on these cards"
            : good ? `✓ All ${check.totalNumbers} numbers found in the abstract` : `⚠ ${check.unverified.length} of ${check.totalNumbers} numbers not found in the abstract: ${check.unverified.join(", ")}`}
        </div>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 4 }}>
          {missingQuotes ? `${missingQuotes} claim(s) couldn't be matched to the abstract. ` : ""}{open ? "Hide" : "Show"} where each claim comes from
        </div>
      </button>
      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
          {check.facts.length === 0 && <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)" }}>No source quotes were returned for this carousel.</div>}
          {check.facts.map((f, i) => (
            <div key={i} style={{ fontSize: 12, lineHeight: 1.5 }}>
              <span style={{ color: f.status === "missing" ? "#fbbf24" : "#6ee7b7", fontWeight: 800 }}>{f.status === "missing" ? "⚠" : "✓"} {f.claim}</span>
              <div style={{ color: "rgba(255,255,255,0.55)", fontStyle: "italic", marginTop: 2 }}>“{f.quote}”</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PaperDrop() {
  const [link, setLink] = useState("");
  const [paper, setPaper] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [linkMsg, setLinkMsg] = useState("");
  const [abstract, setAbstract] = useState("");
  const [audience, setAudience] = useState("public");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null);
  const [image, setImage] = useState(null);
  const [active, setActive] = useState(0);
  const [shareId, setShareId] = useState("");
  const [sharing, setSharing] = useState(false);
  const [files, setFiles] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [copied, setCopied] = useState("");
  const [shared, setShared] = useState(null); // carousel opened from a short link
  const [format, setFormat] = useState("carousel"); // "carousel" or "3mt"
  const [talk, setTalk] = useState(null); // 3MT slide and script
  const [instOverride, setInstOverride] = useState(null); // user-edited institution on the cover
  const exportRefs = useRef([]);
  const previewRef = useRef(null);

  // Open a carousel from a short link: /c/<id>
  useEffect(() => {
    const m = window.location.pathname.match(/^\/c\/([A-Za-z0-9]{8})$/);
    if (!m) return;
    setShared({ loading: true });
    fetch(`/api/share?id=${m[1]}`).then(r => r.json()).then(d => {
      if (!d.carousel) { setShared({ error: "This carousel link doesn't exist." }); return; }
      const c = d.carousel;
      setShared({ id: m[1] });
      setResult({ cards: c.cards, caption: c.caption, hashtags: c.hashtags, facts: c.facts });
      setAbstract(c.abstract || "");
      setPaper(c.paper);
      if (c.image) loadImage(c.image);
      setAudience(c.audience);
      setShareId(m[1]);
    }).catch(() => setShared({ error: "Couldn't load this carousel." }));
  }, []);

  const cards = useMemo(() => {
    const base = result?.cards || SAMPLE.cards;
    if (!paper) return base;
    return base.map(c => c.type === "cover" ? {
      ...c,
      institution: instOverride ?? (paper.institutions?.[0] || c.institution),
      journal: paper.journal || c.journal,
      year: paper.year || c.year,
    } : c.type !== "citation" ? c : {
      ...c,
      title: paper.title || c.title,
      authors: paper.authors?.length ? `${paper.authors[0]}${paper.authors.length > 1 ? " et al." : ""}` : c.authors,
      journal: paper.journal || c.journal,
      year: paper.year || c.year,
      doi: paper.doi || c.doi,
    });
  }, [result, paper, instOverride]);

  const check = useMemo(() => result ? factCheck(cards, abstract, result.facts, paper || {}) : null, [result, cards, abstract, paper]);
  const talkCheck = useMemo(() => talk ? factCheck([{ type: "3mt", ...talk.slide }, { type: "script", parts: talk.script }], abstract, talk.facts, paper || {}) : null, [talk, abstract, paper]);

  const paperUrl = paper?.doi ? `https://doi.org/${paper.doi}` : (paper?.url || ((() => { const d = cards.find(c => c.type === "citation")?.doi; return d && d !== "NA" ? `https://doi.org/${d}` : ""; })()));
  const shareUrl = shareId ? `${window.location.origin}/c/${shareId}` : "";

  const captionText = useMemo(() => {
    if (!result) return "";
    const parts = [result.caption];
    if (paper?.title) parts.push(`📄 ${paper.title}`);
    if (paperUrl) parts.push(`Read the paper: ${paperUrl}`);
    if (shareUrl) parts.push(`Swipe the full breakdown: ${shareUrl}`);
    parts.push("Made with @paperdrop.app");
    if (result.hashtags?.length) parts.push(result.hashtags.map(h => `#${h}`).join(" "));
    return parts.filter(Boolean).join("\n\n");
  }, [result, paper, paperUrl, shareUrl]);

  // Pull the picture into the page once, so previews and exports never refetch it.
  const imageReq = useRef(0);
  async function loadImage(img) {
    const req = ++imageReq.current;
    try {
      const res = await fetch(`/api/image?src=${encodeURIComponent(img.url)}`);
      if (!res.ok || !(res.headers.get("content-type") || "").startsWith("image/")) throw new Error("image");
      const blob = await res.blob();
      const dataUrl = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
      if (req === imageReq.current) setImage({ ...img, dataUrl });
    } catch {
      // No picture we can use: the hook card falls back to its big emoji.
      if (req === imageReq.current) setImage(null);
    }
  }

  function resetOutputs() {
    imageReq.current++;
    setResult(null); setTalk(null); setImage(null); setInstOverride(null); setActive(0); setShareId(""); setFiles(null); setErr("");
  }

  function startOver() {
    resetOutputs(); setPaper(null); setAbstract(""); setLink(""); setLinkMsg(""); setShared(null);
    if (window.location.pathname !== "/") window.history.pushState({}, "", "/");
  }

  async function fetchPaper() {
    const input = link.trim();
    if (!input || fetching) return;
    setFetching(true); setLinkMsg(""); setPaper(null); resetOutputs();
    try {
      const res = await fetch("/api/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ input }) });
      const data = await res.json();
      if (!res.ok || !data.paper) { setLinkMsg(data.error || "Couldn't find that paper."); return; }
      setPaper(data.paper);
      setLink(""); // ready for the next paper
      setAbstract(data.paper.abstract || "");
      if (!data.paper.abstract) setLinkMsg("Found the paper, but its abstract isn't public. Paste the abstract below.");
    } catch { setLinkMsg("Lookup failed. Try again, or paste the abstract below."); }
    finally { setFetching(false); }
  }

  async function generate() {
    if (!abstract.trim() || loading) return;
    setLoading(true); resetOutputs();
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abstract, audience, format, meta: paper ? { title: paper.title, authors: paper.authors, institutions: paper.institutions, journal: paper.journal, year: paper.year, doi: paper.doi } : undefined }),
      });
      const data = await res.json();
      const out = format === "3mt" ? data.talk : data.result;
      if (!res.ok || !out) throw new Error(data.error || "failed");
      if (format === "3mt") setTalk(out); else setResult(out);
      setTimeout(() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
      if (out.imageQuery) {
        fetch(`/api/image?q=${encodeURIComponent(out.imageQuery)}`).then(r => r.json()).then(d => { if (d.image) loadImage(d.image); }).catch(() => {});
      }
    } catch { setErr(format === "3mt" ? "Couldn't make the 3MT slide. Try again, or check the abstract." : "Couldn't generate cards. Try again, or check the abstract."); }
    finally { setLoading(false); }
  }

  async function makeShareLink() {
    if (!result || sharing) return;
    setSharing(true);
    try {
      const res = await fetch("/api/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards, caption: result.caption, hashtags: result.hashtags, facts: result.facts, abstract, audience, image: image ? { url: image.url, credit: image.credit, license: image.license, source: image.source, topic: image.topic } : null, paper: paper ? { title: paper.title, doi: paper.doi, url: paper.url, year: paper.year } : null }),
      });
      const data = await res.json();
      if (!res.ok || !data.id) throw new Error();
      setShareId(data.id);
      copy(`${window.location.origin}/c/${data.id}`, "link");
    } catch { setErr("Couldn't create a share link. Try again."); }
    finally { setSharing(false); }
  }

  async function prepareImages() {
    setExporting(true); setFiles(null);
    try {
      await new Promise(r => setTimeout(r, 50));
      const made = await renderCards(exportRefs.current.slice(0, cards.length), slug(paper?.title || cards[0]?.headline));
      setFiles(made);
    } catch { setErr("Couldn't make the images. Try again."); }
    finally { setExporting(false); }
  }

  async function saveImages() {
    if (!files) return;
    const name = slug(paper?.title || cards[0]?.headline);
    if (canShareFiles(files)) {
      try { await navigator.share({ files, title: "PaperDrop carousel" }); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    await downloadZip(files, name);
  }

  function copy(text, what) {
    navigator.clipboard?.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(""), 2000); }).catch(() => {});
  }

  const canGenerate = abstract.trim() && !loading;
  const showEditor = !shared?.id;

  return (
    <div style={{ minHeight: "100vh", background: "#07070d", color: "white", fontFamily: "'Inter',system-ui,sans-serif" }}>
      <nav style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "max(16px, env(safe-area-inset-top)) 20px 16px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <a href="/" onClick={e => { e.preventDefault(); startOver(); }} style={{ display: "flex", alignItems: "center", gap: 8, color: "white", textDecoration: "none" }}>
          <span style={{ fontSize: 24 }}>💧</span>
          <span style={{ fontWeight: 900, fontSize: 19, letterSpacing: "-0.03em" }}>PaperDrop</span>
        </a>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" aria-label="PaperDrop on Instagram" style={{ color: "rgba(255,255,255,0.6)", display: "flex" }}><InstagramIcon size={20} /></a>
          <a href="https://github.com/zeitgeist-hq/PaperDrop" target="_blank" rel="noreferrer" style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.35)", textDecoration: "none", letterSpacing: "0.1em", textTransform: "uppercase" }}>Open source</a>
        </div>
      </nav>

      <div style={{ maxWidth: 1000, margin: "0 auto", padding: "36px 20px 60px" }}>
        {showEditor && (
          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <h1 style={{ fontSize: "clamp(30px,7vw,44px)", fontWeight: 900, lineHeight: 1.15, letterSpacing: "-0.04em", margin: "0 0 12px" }}>
              Turn any paper into a<br />
              <span style={{ background: "linear-gradient(90deg,#a78bfa,#f472b6,#fb923c)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>scroll-worthy story.</span>
            </h1>
            <p style={{ color: "rgba(255,255,255,0.45)", fontSize: 15, maxWidth: 420, margin: "0 auto", lineHeight: 1.6 }}>
              Paste a paper link or abstract. Get a fact-checked carousel, a caption and images ready to post.
            </p>
          </div>
        )}
        {shared?.loading && <p style={{ textAlign: "center", color: "rgba(255,255,255,0.5)" }}>Loading carousel…</p>}
        {shared?.error && <p style={{ textAlign: "center", color: "#fbbf24" }}>{shared.error}</p>}

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 40, alignItems: "start" }}>
          {showEditor && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div>
                <label style={ui.label}>Paste a paper link or DOI</label>
                <div style={{ display: "flex", gap: 8 }}>
                  <input value={link} onChange={e => { setLink(e.target.value); setLinkMsg(""); }}
                    onKeyDown={e => { if (e.key === "Enter") fetchPaper(); }}
                    placeholder="doi.org/…, arxiv.org/abs/…, PubMed or journal link"
                    inputMode="url" autoCapitalize="none" autoCorrect="off"
                    style={{ ...ui.input, flex: 1, minWidth: 0 }} />
                  <button onClick={fetchPaper} disabled={!link.trim() || fetching}
                    style={{ ...ui.ghostBtn, borderColor: "rgba(124,58,237,0.5)", background: "rgba(124,58,237,0.2)", color: "#ddd6fe", opacity: link.trim() && !fetching ? 1 : 0.5 }}>
                    {fetching ? "Finding…" : "Fetch"}
                  </button>
                </div>
                {paper && (
                  <div style={{ ...ui.panel, marginTop: 10, padding: "10px 12px", display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <div style={{ flex: 1 }}>
                      <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "rgba(255,255,255,0.85)", lineHeight: 1.45 }}>{paper.title}</p>
                      <p style={{ margin: "4px 0 0", fontSize: 11, color: "rgba(255,255,255,0.45)" }}>
                        {[paper.authors?.length ? `${paper.authors[0]}${paper.authors.length > 1 ? " et al." : ""}` : "", paper.journal, paper.year].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <button onClick={startOver} title="Clear this paper" style={{ background: "none", border: "none", color: "rgba(255,255,255,0.4)", fontSize: 18, cursor: "pointer", padding: 0 }}>×</button>
                  </div>
                )}
                {linkMsg && <p style={{ color: "#fbbf24", fontSize: 12, margin: "8px 0 0" }}>{linkMsg}</p>}
              </div>

              <div>
                <label style={ui.label}>{paper?.abstract ? "Abstract (fetched, edit if you like)" : "Or paste the abstract"}</label>
                <textarea value={abstract} onChange={e => setAbstract(e.target.value)} placeholder="Paste a journal abstract here…" rows={7}
                  style={{ ...ui.input, width: "100%", resize: "vertical", lineHeight: 1.6, fontSize: 13 }} />
              </div>

              <div>
                <label style={ui.label}>What do you want to make?</label>
                <div style={{ display: "flex", gap: 6 }}>
                  {[{ id: "carousel", label: "📱 Social carousel" }, { id: "3mt", label: "🎤 3MT slide + script" }].map(f => (
                    <button key={f.id} onClick={() => setFormat(f.id)} style={{ flex: 1, padding: "11px 4px", borderRadius: 12, fontSize: 12, fontWeight: 800, cursor: "pointer", border: format === f.id ? "1px solid transparent" : "1px solid rgba(255,255,255,0.1)", background: format === f.id ? "linear-gradient(135deg,#7c3aed,#db2777)" : "rgba(255,255,255,0.04)", color: format === f.id ? "white" : "rgba(255,255,255,0.55)" }}>{f.label}</button>
                  ))}
                </div>
                {format === "3mt" && <p style={{ fontSize: 11, color: "rgba(255,255,255,0.45)", margin: "8px 0 0", lineHeight: 1.5 }}>One static slide and a spoken script under three minutes, for Three Minute Thesis and other short research talks.</p>}
              </div>

              {format === "carousel" && <div>
                <label style={ui.label}>Who is it for?</label>
                <div style={{ display: "flex", gap: 6 }}>
                  {AUDIENCES.map(a => (
                    <button key={a.id} onClick={() => setAudience(a.id)} style={{ flex: 1, padding: "10px 4px", borderRadius: 12, fontSize: 12, fontWeight: 800, cursor: "pointer", border: audience === a.id ? "1px solid transparent" : "1px solid rgba(255,255,255,0.1)", background: audience === a.id ? "linear-gradient(135deg,#7c3aed,#db2777)" : "rgba(255,255,255,0.04)", color: audience === a.id ? "white" : "rgba(255,255,255,0.55)" }}>{a.label}</button>
                  ))}
                </div>
              </div>}

              <button onClick={generate} disabled={!canGenerate} style={{ ...ui.primaryBtn, padding: 15, fontSize: 13, letterSpacing: "0.15em", textTransform: "uppercase", opacity: canGenerate ? 1 : 0.4, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, boxShadow: canGenerate ? "0 0 40px rgba(124,58,237,0.35)" : "none" }}>
                {loading ? <><Dots /><span>Generating…</span></> : (result || talk) ? "Regenerate" : format === "3mt" ? "Make my 3MT slide" : "Generate carousel"}
              </button>
              {err && <p style={{ color: "#f87171", fontSize: 13, textAlign: "center", margin: 0 }}>{err}</p>}
              {(result || talk) && <button onClick={startOver} style={{ ...ui.ghostBtn }}>Start a new paper</button>}
            </div>
          )}

          {talk && (
            <div ref={previewRef} style={{ display: "flex", flexDirection: "column", gap: 16, scrollMarginTop: 16 }}>
              <ThreeMTView talk={talk} image={image} paper={paper} onError={setErr} factPanel={<FactPanel check={talkCheck} />} />
              {paperUrl && (
                <a href={paperUrl} target="_blank" rel="noreferrer" style={{ ...ui.ghostBtn, textAlign: "center", textDecoration: "none", color: "#5eead4", borderColor: "rgba(94,234,212,0.35)" }}>📄 Read the full paper</a>
              )}
            </div>
          )}

          {!talk && (!shared || shared.id) && (
            <div ref={previewRef} style={{ display: "flex", flexDirection: "column", gap: 16, scrollMarginTop: 16 }}>
              {!result && !shared && <p style={{ textAlign: "center", fontSize: 12, color: "rgba(255,255,255,0.35)", margin: 0 }}>Example preview</p>}
              <Preview cards={cards} image={image} check={check} active={active} setActive={setActive} />

              {paperUrl && (
                <a href={paperUrl} target="_blank" rel="noreferrer" style={{ ...ui.ghostBtn, textAlign: "center", textDecoration: "none", color: "#5eead4", borderColor: "rgba(94,234,212,0.35)" }}>📄 Read the full paper</a>
              )}

              {result && (
                <>
                  <FactPanel check={check} />

                  {cards[0]?.type === "cover" && !shared?.id && (
                    <div style={ui.panel}>
                      <div style={{ ...ui.label, marginBottom: 8 }}>Cover credit</div>
                      <input value={cards[0].institution || ""} onChange={e => { setInstOverride(e.target.value); setFiles(null); setShareId(""); }} placeholder="University or lab behind the study"
                        style={{ ...ui.input, width: "100%", fontSize: 13 }} />
                      <p style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", margin: "6px 0 0" }}>Filled in from the paper's author list. Fix it if the wrong institution shows up.</p>
                    </div>
                  )}

                  <div style={ui.panel}>
                    <div style={{ ...ui.label, marginBottom: 8 }}>Post it</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {!files && <button onClick={prepareImages} disabled={exporting} style={ui.primaryBtn}>{exporting ? "Making images…" : "🖼️ Make images"}</button>}
                      {files && <button onClick={saveImages} style={ui.primaryBtn}>⬇️ Save {files.length} images</button>}
                      <button onClick={shareUrl ? () => copy(shareUrl, "link") : makeShareLink} disabled={sharing} style={ui.ghostBtn}>
                        {sharing ? "Creating link…" : copied === "link" ? "✓ Link copied" : shareUrl ? "🔗 Copy share link" : "🔗 Get share link"}
                      </button>
                    </div>
                    {files && <p style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", margin: "8px 0 0" }}>1080 × 1350 PNGs, the size Instagram and LinkedIn use. On a phone, choose “Save Images” to put them in Photos.</p>}
                    {shareUrl && <p style={{ fontSize: 12, color: "#c4b5fd", margin: "8px 0 0", wordBreak: "break-all" }}>{shareUrl}</p>}
                  </div>

                  {captionText && (
                    <div style={ui.panel}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <span style={{ ...ui.label, marginBottom: 0 }}>Caption</span>
                        <button onClick={() => copy(captionText, "caption")} style={{ ...ui.ghostBtn, padding: "6px 10px", fontSize: 12 }}>{copied === "caption" ? "✓ Copied" : "Copy"}</button>
                      </div>
                      <p style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.6, color: "rgba(255,255,255,0.8)", margin: 0 }}>{captionText}</p>
                      {!shareUrl && <p style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", margin: "8px 0 0" }}>Tip: get a share link first and it's added to the caption.</p>}
                    </div>
                  )}

                  {shared?.id && <button onClick={startOver} style={{ ...ui.primaryBtn, padding: 15 }}>💧 Make your own from any paper</button>}
                </>
              )}
            </div>
          )}
        </div>

        <div style={{ marginTop: 60, textAlign: "center", color: "rgba(255,255,255,0.2)", fontSize: 11, lineHeight: 1.7 }}>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "rgba(255,255,255,0.55)", textDecoration: "none", fontWeight: 700, fontSize: 13, marginBottom: 10 }}><InstagramIcon size={16} /> @paperdrop.app</a><br />
          PaperDrop · making science scroll-worthy · open source, built with Claude<br />
          Paper details from OpenAlex, Crossref, Europe PMC, Semantic Scholar and arXiv. Images from Wikimedia Commons.
        </div>
      </div>

      {/* Full-size copies of the cards, off screen, used only for image export. */}
      {result && (
        <div aria-hidden style={{ position: "fixed", left: -20000, top: 0, pointerEvents: "none" }}>
          {cards.map((c, i) => (
            <div key={i} ref={el => { exportRefs.current[i] = el; }} style={{ width: CARD_W, height: CARD_H }}>
              <CardView card={c} index={i} total={cards.length} image={image} checked={check?.perCard?.[i]?.numbers?.length > 0 && check.perCard[i].allOk} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
