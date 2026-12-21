import { useEffect, useMemo, useRef, useState } from "react";
import { Fit, isPhoto } from "./Card.jsx";
import { renderCards, canShareFiles, slug } from "./exportImages.js";

// Three Minute Thesis: one static 16:9 slide (no animation, per 3MT rules)
// plus a spoken script timed to fit inside three minutes.
export const SLIDE_W = 1920;
export const SLIDE_H = 1080;
const WPM = 140; // a relaxed, clear speaking pace
const FONT = "'Inter','SF Pro Display',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif";

export function SlideView({ slide, image, presenter }) {
  const hasStat = !!(slide.bigStat && slide.bigStat.trim());
  const who = [presenter?.name, presenter?.school].filter(Boolean).join(" · ");
  return (
    <div style={{ width: SLIDE_W, height: SLIDE_H, background: "linear-gradient(135deg,#1e1b4b 0%,#4c1d95 55%,#9d174d 100%)", color: "#fff", fontFamily: FONT, display: "flex", padding: 110, boxSizing: "border-box", gap: 90, overflow: "hidden" }}>
      <div style={{ flex: "0 0 980px", display: "flex", flexDirection: "column" }}>
        <Fit text={slide.title} max={112} min={40} height={hasStat ? 300 : 440} color="#fff" lh={1.08} style={{ flexShrink: 0 }} />
        <div style={{ height: 30, flexShrink: 0 }} />
        {hasStat && (
          <div style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
            <Fit text={slide.bigStat} max={210} min={60} height={220} color="#fbbf24" lh={1} style={{ flexShrink: 0 }} />
            <Fit text={slide.statLabel} max={44} min={20} height={58} weight={700} color="rgba(255,255,255,0.8)" style={{ flexShrink: 0 }} />
          </div>
        )}
        <div style={{ flex: 1 }} />
        <div style={{ borderLeft: "10px solid #fbbf24", paddingLeft: 36, flexShrink: 0 }}>
          <Fit text={slide.takeaway} max={50} min={22} height={130} weight={700} color="#fff" lh={1.25} style={{ justifyContent: "center" }} />
        </div>
        {who && <div style={{ marginTop: 30, flexShrink: 0, fontSize: 30, fontWeight: 600, color: "rgba(255,255,255,0.65)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{who}</div>}
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
        {image ? (
          <>
            <div style={{ height: 720, borderRadius: 44, background: "#fff", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <img src={image.dataUrl || image.url} crossOrigin="anonymous" alt={image.topic || ""} style={isPhoto(image) ? { width: "100%", height: "100%", objectFit: "cover" } : { maxWidth: "92%", maxHeight: "92%", objectFit: "contain" }} />
            </div>
            <div style={{ marginTop: 16, fontSize: 20, color: "rgba(255,255,255,0.55)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              Image: {image.credit} · {image.license} · Wikimedia Commons
            </div>
          </>
        ) : (
          <div style={{ fontSize: 420, lineHeight: 1, textAlign: "center" }}>{slide.emoji || "🔬"}</div>
        )}
      </div>
    </div>
  );
}

function words(t = "") { return (t.trim().match(/\S+/g) || []).length; }
function mmss(sec) { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }

const ui = {
  label: { fontSize: 10, fontWeight: 900, letterSpacing: "0.2em", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", display: "block", marginBottom: 8 },
  input: { background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 12, padding: "10px 12px", fontSize: 13, color: "rgba(255,255,255,0.85)", outline: "none", fontFamily: "inherit", boxSizing: "border-box", width: "100%" },
  ghostBtn: { padding: "11px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)", background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.8)", fontWeight: 700, fontSize: 13, cursor: "pointer" },
  primaryBtn: { padding: "13px 16px", borderRadius: 14, border: "none", background: "linear-gradient(135deg,#7c3aed,#db2777)", color: "white", fontWeight: 800, fontSize: 14, cursor: "pointer" },
  panel: { background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 18, padding: 16 },
};

export default function ThreeMTView({ talk, image, paper, factPanel, onError }) {
  const [slide, setSlide] = useState(talk.slide);
  const [presenter, setPresenter] = useState({ name: "", school: "" });
  const [busy, setBusy] = useState("");
  const [copied, setCopied] = useState(false);
  const [width, setWidth] = useState(() => Math.min(560, (typeof window !== "undefined" ? window.innerWidth : 600) - 40));
  const exportRef = useRef(null);

  useEffect(() => { setSlide(talk.slide); }, [talk]);
  useEffect(() => {
    const on = () => setWidth(Math.min(560, window.innerWidth - 40));
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  const total = useMemo(() => talk.script.reduce((n, p) => n + words(p.text), 0), [talk]);
  const seconds = (total / WPM) * 60;
  const scriptText = talk.script.map(p => `${p.part}\n${p.text}`).join("\n\n");
  const name = slug(paper?.title || slide.title);
  const scale = width / SLIDE_W;

  async function slideFile() {
    const [file] = await renderCards([exportRef.current], `${name}-3mt-slide`, { width: SLIDE_W, height: SLIDE_H });
    return file;
  }

  async function savePng() {
    setBusy("png");
    try {
      const file = await slideFile();
      if (canShareFiles([file])) {
        try { await navigator.share({ files: [file] }); return; } catch (e) { if (e?.name === "AbortError") return; }
      }
      download(file, file.name);
    } catch { onError?.("Couldn't make the slide image. Try again."); }
    finally { setBusy(""); }
  }

  async function savePptx() {
    setBusy("pptx");
    try {
      const file = await slideFile();
      const dataUrl = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
      const { default: PptxGenJS } = await import("pptxgenjs");
      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE"; // 13.33 x 7.5 in, 16:9
      pptx.title = slide.title;
      const s = pptx.addSlide();
      s.addImage({ data: dataUrl, x: 0, y: 0, w: 13.333, h: 7.5 });
      s.addNotes(scriptText);
      await pptx.writeFile({ fileName: `${name}-3mt.pptx` });
    } catch { onError?.("Couldn't make the PowerPoint file. Try again."); }
    finally { setBusy(""); }
  }

  function copyScript() {
    navigator.clipboard?.writeText(scriptText).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }).catch(() => {});
  }

  const edit = (k) => (e) => setSlide(s => ({ ...s, [k]: e.target.value }));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ width, height: SLIDE_H * scale, borderRadius: 14, overflow: "hidden", boxShadow: "0 30px 80px rgba(0,0,0,0.6)", margin: "0 auto" }}>
        <div style={{ width: SLIDE_W, height: SLIDE_H, transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <SlideView slide={slide} image={image} presenter={presenter} />
        </div>
      </div>
      <p style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", textAlign: "center", margin: 0 }}>One static slide, no animation: built for 3MT rules. Check your own competition's rules too.</p>

      <div style={ui.panel}>
        <div style={ui.label}>Make it yours</div>
        <div style={{ display: "grid", gap: 8 }}>
          <input style={ui.input} value={slide.title} onChange={edit("title")} placeholder="Talk title" />
          <div style={{ display: "flex", gap: 8 }}>
            <input style={{ ...ui.input, flex: "0 0 34%" }} value={slide.bigStat} onChange={edit("bigStat")} placeholder="Big number" />
            <input style={ui.input} value={slide.statLabel} onChange={edit("statLabel")} placeholder="What it means" />
          </div>
          <input style={ui.input} value={slide.takeaway} onChange={edit("takeaway")} placeholder="One-line takeaway" />
          <div style={{ display: "flex", gap: 8 }}>
            <input style={ui.input} value={presenter.name} onChange={e => setPresenter(p => ({ ...p, name: e.target.value }))} placeholder="Your name (optional)" />
            <input style={ui.input} value={presenter.school} onChange={e => setPresenter(p => ({ ...p, school: e.target.value }))} placeholder="University (optional)" />
          </div>
        </div>
      </div>

      {factPanel}

      <div style={ui.panel}>
        <div style={ui.label}>Download</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <button onClick={savePptx} disabled={!!busy} style={ui.primaryBtn}>{busy === "pptx" ? "Making PowerPoint…" : "📊 PowerPoint (.pptx)"}</button>
          <button onClick={savePng} disabled={!!busy} style={ui.ghostBtn}>{busy === "png" ? "Making image…" : "🖼️ Slide image (PNG)"}</button>
        </div>
        <p style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", margin: "8px 0 0" }}>The PowerPoint has your script in the speaker notes.</p>
      </div>

      <div style={ui.panel}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <span style={{ ...ui.label, marginBottom: 0 }}>Your 3-minute script</span>
          <button onClick={copyScript} style={{ ...ui.ghostBtn, padding: "6px 10px", fontSize: 12 }}>{copied ? "✓ Copied" : "Copy"}</button>
        </div>
        <p style={{ fontSize: 12, margin: "0 0 12px", color: seconds > 180 ? "#fbbf24" : "#6ee7b7", fontWeight: 700 }}>
          {total} words · about {mmss(seconds)} at a relaxed pace{seconds > 180 ? ", trim a little to stay under 3:00" : ""}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {talk.script.map((p, i) => (
            <div key={i}>
              <div style={{ fontSize: 11, fontWeight: 900, color: "#c4b5fd", letterSpacing: "0.08em", textTransform: "uppercase" }}>{p.part} · {words(p.text)} words</div>
              <p style={{ margin: "4px 0 0", fontSize: 14, lineHeight: 1.65, color: "rgba(255,255,255,0.85)" }}>{p.text}</p>
            </div>
          ))}
        </div>
      </div>

      <div aria-hidden style={{ position: "fixed", left: -30000, top: 0, pointerEvents: "none" }}>
        <div ref={exportRef} style={{ width: SLIDE_W, height: SLIDE_H }}>
          <SlideView slide={slide} image={image} presenter={presenter} />
        </div>
      </div>
    </div>
  );
}

function download(file, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
