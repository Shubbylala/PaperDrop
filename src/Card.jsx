import { useLayoutEffect, useRef } from "react";

// Every card is laid out once at 1080 x 1350 (Instagram and LinkedIn portrait
// size). The preview scales it down, and the export saves it at full size, so
// what you see is exactly what you post.
export const CARD_W = 1080;
export const CARD_H = 1350;
const PAD = 88;

export const THEMES = {
  hook: { bg: "linear-gradient(135deg,#7c3aed,#4f46e5)", label: "The finding" },
  methods: { bg: "linear-gradient(135deg,#c026d3,#db2777)", label: "The study" },
  finding: { bg: "linear-gradient(135deg,#e11d48,#ea580c)", label: "Key data" },
  "so-what": { bg: "linear-gradient(135deg,#f59e0b,#eab308)", label: "Why it matters", dark: true },
  citation: { bg: "linear-gradient(135deg,#0d9488,#0891b2)", label: "The source" },
};

// Photos fill their frame; diagrams and structures sit whole on white.
export const isPhoto = (img) => /\.jpe?g(\/|\?|$)/i.test(decodeURIComponent(img?.url || ""));

const FONT = "'Inter','SF Pro Display',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

// Hyphenated words ("Self-healing") stay on one line; the text shrinks instead.
function keepHyphens(text) {
  return String(text ?? "").split(/(\s+)/).map((t, i) =>
    t.includes("-") ? <span key={i} style={{ whiteSpace: "nowrap" }}>{t}</span> : t);
}

// Shrinks its text until it fits its box without cutting or splitting words.
export function Fit({ text, max, min = 18, height, weight = 900, color, lh = 1.12, align = "left", family, style }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = max;
      el.style.fontSize = `${size}px`;
      let guard = 0;
      while ((el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) && size > min && guard++ < 80) {
        size -= Math.max(1, Math.round(size * 0.05));
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    // Measure again once web fonts finish loading, since they change text width.
    let live = true;
    document.fonts?.ready?.then(() => { if (live) fit(); });
    return () => { live = false; };
  }, [text, max, min, height]);
  return (
    <div ref={ref} style={{
      height, width: "100%", overflow: "hidden", fontWeight: weight, color, lineHeight: lh, textAlign: align,
      wordBreak: "normal", overflowWrap: "normal", hyphens: "manual", fontFamily: family || FONT,
      display: "flex", flexDirection: "column", justifyContent: align === "center" ? "center" : "flex-start",
      ...style,
    }}>
      <span style={{ display: "block", whiteSpace: "pre-line" }}>{keepHyphens(text)}</span>
    </div>
  );
}

function Header({ label, index, total, mc }) {
  return (
    <div style={{ height: 60, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
      <span style={{ fontSize: 30, fontWeight: 900, letterSpacing: "0.18em", textTransform: "uppercase", color: mc }}>{label}</span>
      <span style={{ fontSize: 28, fontWeight: 800, color: mc }}>{index + 1}/{total}</span>
    </div>
  );
}

function Footer({ index, total, dark, checked, mc }) {
  return (
    <div style={{ height: 70, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 24, fontWeight: 700, color: mc }}>
        <span>{checked ? "✓ Numbers checked against the paper's abstract" : ""}</span>
        <span style={{ fontWeight: 900, letterSpacing: "0.02em" }}>PaperDrop</span>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} style={{ height: 8, flex: 1, borderRadius: 99, background: i === index ? (dark ? "rgba(0,0,0,0.55)" : "rgba(255,255,255,0.95)") : (dark ? "rgba(0,0,0,0.15)" : "rgba(255,255,255,0.25)") }} />
        ))}
      </div>
    </div>
  );
}

function Emoji({ e, size = 120 }) {
  return <div style={{ fontSize: size, lineHeight: 1, height: size + 20 }}>{e}</div>;
}

export function CardView({ card, index, total, image, checked }) {
  const theme = THEMES[card.type] || THEMES.hook;
  const dark = !!theme.dark;
  const tc = dark ? "#1c1917" : "#ffffff";
  const mc = dark ? "rgba(28,25,23,0.62)" : "rgba(255,255,255,0.72)";
  const panel = dark ? "rgba(0,0,0,0.09)" : "rgba(255,255,255,0.15)";
  const showCheck = checked && card.type !== "citation";

  let body = null;
  if (card.type === "hook") {
    body = image ? (
      <>
        <div style={{ height: 470, borderRadius: 36, overflow: "hidden", background: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <img src={image.dataUrl || image.url} crossOrigin="anonymous" alt={image.topic || ""} style={isPhoto(image) ? { width: "100%", height: "100%", objectFit: "cover" } : { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
        </div>
        <div style={{ height: 30, marginTop: 8, fontSize: 19, color: mc, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          Image: {image.credit} · {image.license} · Wikimedia Commons
        </div>
        <div style={{ height: 22 }} />
        <Fit text={card.headline} max={100} height={300} color={tc} />
        <div style={{ height: 20 }} />
        <Fit text={card.subtext} max={44} min={16} height={134} weight={600} color={mc} lh={1.35} />
      </>
    ) : (
      <>
        <Emoji e={card.emoji} size={190} />
        <div style={{ flex: 1 }} />
        <Fit text={card.headline} max={128} height={430} color={tc} />
        <div style={{ height: 24 }} />
        <Fit text={card.subtext} max={52} min={18} height={200} weight={600} color={mc} lh={1.35} />
      </>
    );
  } else if (card.type === "methods") {
    const stats = (card.stats || []).slice(0, 3);
    body = (
      <>
        <Emoji e={card.emoji} />
        <Fit text={card.headline} max={76} height={120} color={tc} />
        <div style={{ height: 30 }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 24 }}>
          {stats.map((s, i) => (
            <div key={i} style={{ flex: 1, background: panel, borderRadius: 34, padding: "22px 36px", display: "flex", alignItems: "center", gap: 32, minHeight: 0 }}>
              <div style={{ fontSize: 76, width: 96, textAlign: "center", flexShrink: 0 }}>{s.icon}</div>
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "center", gap: 6 }}>
                <Fit text={s.value} max={84} min={22} height={100} color={tc} />
                <Fit text={s.label} max={36} min={14} height={48} weight={700} color={mc} />
              </div>
            </div>
          ))}
        </div>
      </>
    );
  } else if (card.type === "finding") {
    body = (
      <>
        <Emoji e={card.emoji} />
        <Fit text={card.headline} max={62} height={160} weight={800} color={mc} align="center" />
        <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
          <Fit text={card.bigStat} max={300} min={40} height={380} color={tc} align="center" lh={1} />
        </div>
        <Fit text={card.comparison} max={50} min={18} height={190} weight={600} color={mc} align="center" lh={1.3} />
      </>
    );
  } else if (card.type === "so-what") {
    body = (
      <>
        <Emoji e={card.emoji} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 24 }}>
          {(card.points || []).slice(0, 3).map((p, i) => (
            <div key={i} style={{ flex: 1, background: panel, borderRadius: 30, padding: "26px 34px", display: "flex", gap: 28, alignItems: "center", minHeight: 0 }}>
              <span style={{ fontSize: 48, fontWeight: 900, color: mc, width: 70, flexShrink: 0 }}>0{i + 1}</span>
              <Fit text={p} max={46} min={16} height={200} weight={700} color={tc} lh={1.3} style={{ justifyContent: "center" }} />
            </div>
          ))}
        </div>
      </>
    );
  } else if (card.type === "citation") {
    const doi = card.doi && card.doi !== "NA" ? card.doi : "";
    body = (
      <>
        <Emoji e={card.emoji || "📄"} />
        <Fit text={card.title || "Read the original paper"} max={64} min={22} height={260} color={tc} lh={1.18} />
        <div style={{ height: 30 }} />
        <div style={{ background: panel, borderRadius: 34, padding: "34px 40px", display: "flex", flexDirection: "column", gap: 22 }}>
          {[["Authors", card.authors], ["Published in", [card.journal, card.year].filter(x => x && x !== "NA").join(" · ")], ["DOI", doi]].filter(([, v]) => v).map(([k, v]) => (
            <div key={k}>
              <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: "0.18em", textTransform: "uppercase", color: mc }}>{k}</div>
              {k === "DOI"
                ? <div style={{ fontSize: 30, fontFamily: "ui-monospace,Menlo,monospace", color: tc, wordBreak: "break-all", marginTop: 6 }}>{v}</div>
                : <Fit text={v} max={44} min={18} height={k === "Authors" ? 60 : 90} color={tc} style={{ marginTop: 6 }} />}
            </div>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ background: "#ffffff", color: "#0f766e", borderRadius: 28, padding: "30px 36px", fontSize: 34, fontWeight: 900, textAlign: "center" }}>
          {doi ? `Read it: doi.org/${doi}` : "Read the full paper"}
        </div>
      </>
    );
  }

  return (
    <div style={{
      width: CARD_W, height: CARD_H, background: theme.bg, padding: PAD, boxSizing: "border-box",
      display: "flex", flexDirection: "column", fontFamily: FONT, color: tc, overflow: "hidden",
    }}>
      <Header label={theme.label} index={index} total={total} mc={mc} />
      <div style={{ height: 30 }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0 }}>{body}</div>
      <div style={{ height: 30 }} />
      <Footer index={index} total={total} dark={dark} checked={showCheck} mc={mc} />
    </div>
  );
}
