import { useState } from "react";

const SAMPLE_CARDS = [
  { type:"hook", emoji:"\u{1F9E0}", label:"THE FINDING", headline:"Chronic stress literally shrinks your brain", subtext:"A meta-analysis of 3,200 people finally confirmed what we suspected.", bg:"linear-gradient(135deg,#7c3aed,#4f46e5)" },
  { type:"methods", emoji:"\u{1F52C}", label:"THE STUDY", headline:"How they tested it", stats:[{icon:"\u{1F465}",value:"3,200",label:"Participants"},{icon:"\u{1F4C5}",value:"12 yrs",label:"Follow-up"},{icon:"\u{1F3E5}",value:"18",label:"Institutions"}], bg:"linear-gradient(135deg,#c026d3,#db2777)" },
  { type:"finding", emoji:"\u{1F4CA}", label:"KEY DATA", headline:"Hippocampus volume reduced by", bigStat:"14%", comparison:"in high-stress individuals vs controls", bg:"linear-gradient(135deg,#e11d48,#ea580c)" },
  { type:"so-what", emoji:"\u26A1", label:"WHY IT MATTERS", points:["Memory and emotion both live in the hippocampus","Strongest effect in people under 35","It is reversible with intervention"], bg:"linear-gradient(135deg,#d97706,#ca8a04)", dark:true },
  { type:"citation", emoji:"\u{1F4C4}", label:"THE SOURCE", authors:"Chen et al., 2024", journal:"Nature Neuroscience", doi:"10.1038/s41593-024-01234-5", bg:"linear-gradient(135deg,#0d9488,#0891b2)" },
];

function ProgressBar({ active, dark }) {
  return (
    <div style={{ display:"flex", gap:6 }}>
      {SAMPLE_CARDS.map((_,i) => (
        <div key={i} style={{ height:3, flex:1, borderRadius:99,
          background: i===active
            ? (dark ? "rgba(0,0,0,0.5)" : "rgba(255,255,255,0.9)")
            : (dark ? "rgba(0,0,0,0.15)" : "rgba(255,255,255,0.2)")
        }}/>
      ))}
    </div>
  );
}

function Card({ card, active, index }) {
  const tc = card.dark ? "#1c1917" : "#fff";
  const mc = card.dark ? "rgba(28,25,23,0.5)" : "rgba(255,255,255,0.55)";
  const base = {
    position:"absolute", inset:0, background:card.bg,
    display:"flex", flexDirection:"column", justifyContent:"space-between",
    padding:"28px 22px 18px",
    transition:"opacity 0.4s, transform 0.4s",
    opacity: active ? 1 : 0,
    transform: active ? "translateX(0)" : "translateX(60px)",
    pointerEvents: active ? "auto" : "none",
  };
  const lbl = <span style={{ fontSize:10, fontWeight:900, letterSpacing:"0.2em", color:mc, textTransform:"uppercase" }}>{card.label}</span>;

  if (card.type==="hook") return (
    <div style={base}>
      <div>{lbl}<div style={{fontSize:54,marginTop:18}}>{card.emoji}</div></div>
      <div>
        <h2 style={{fontSize:24,fontWeight:900,color:tc,lineHeight:1.25,margin:0}}>{card.headline}</h2>
        <p style={{marginTop:10,color:mc,fontSize:13,lineHeight:1.65}}>{card.subtext}</p>
      </div>
      <ProgressBar active={index} dark={card.dark}/>
    </div>
  );
  if (card.type==="methods") return (
    <div style={base}>
      <div>{lbl}<div style={{fontSize:42,marginTop:14}}>{card.emoji}</div><h2 style={{fontSize:20,fontWeight:900,color:tc,marginTop:8}}>{card.headline}</h2></div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
        {card.stats.map((s,i)=>(
          <div key={i} style={{background:"rgba(255,255,255,0.15)",borderRadius:14,padding:"12px 6px",textAlign:"center"}}>
            <div style={{fontSize:20}}>{s.icon}</div>
            <div style={{fontSize:18,fontWeight:900,color:tc,marginTop:4}}>{s.value}</div>
            <div style={{fontSize:10,color:mc,marginTop:2,fontWeight:600}}>{s.label}</div>
          </div>
        ))}
      </div>
      <ProgressBar active={index} dark={card.dark}/>
    </div>
  );
  if (card.type==="finding") return (
    <div style={base}>
      <div>{lbl}<div style={{fontSize:42,marginTop:14}}>{card.emoji}</div></div>
      <div style={{textAlign:"center"}}>
        <p style={{color:mc,fontSize:14,fontWeight:700,margin:0}}>{card.headline}</p>
        <div style={{fontSize:78,fontWeight:900,color:tc,lineHeight:1,margin:"8px 0",textShadow:"0 0 40px rgba(255,255,255,0.25)"}}>{card.bigStat}</div>
        <p style={{color:mc,fontSize:13}}>{card.comparison}</p>
      </div>
      <ProgressBar active={index} dark={card.dark}/>
    </div>
  );
  if (card.type==="so-what") return (
    <div style={base}>
      <div>{lbl}<div style={{fontSize:42,marginTop:14}}>{card.emoji}</div></div>
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        {card.points.map((p,i)=>(
          <div key={i} style={{display:"flex",gap:10,alignItems:"flex-start",background:"rgba(0,0,0,0.1)",borderRadius:12,padding:"10px 12px"}}>
            <span style={{fontWeight:900,fontSize:14,color:mc,minWidth:20}}>0{i+1}</span>
            <p style={{margin:0,fontSize:13,fontWeight:600,color:tc,lineHeight:1.5}}>{p}</p>
          </div>
        ))}
      </div>
      <div style={{display:"flex",gap:6}}>
        {SAMPLE_CARDS.map((_,i)=>(
          <div key={i} style={{height:3,flex:1,borderRadius:99,background:i===index?"rgba(0,0,0,0.5)":"rgba(0,0,0,0.15)"}}/>
        ))}
      </div>
    </div>
  );
  if (card.type==="citation") return (
    <div style={base}>
      <div>{lbl}<div style={{fontSize:42,marginTop:14}}>{card.emoji}</div></div>
      <div style={{background:"rgba(255,255,255,0.12)",borderRadius:18,padding:"16px 14px",display:"flex",flexDirection:"column",gap:12}}>
        {[["Authors",card.authors],["Published in",card.journal],["DOI",card.doi]].map(([k,v])=>(
          <div key={k}>
            <p style={{margin:0,fontSize:9,fontWeight:900,letterSpacing:"0.2em",color:mc,textTransform:"uppercase"}}>{k}</p>
            <p style={{margin:"3px 0 0",fontSize:k==="DOI"?11:15,fontWeight:k==="DOI"?400:900,color:"#fff",fontFamily:k==="DOI"?"monospace":"inherit",wordBreak:"break-all"}}>{v}</p>
          </div>
        ))}
      </div>
      <button style={{background:"white",color:"#0d9488",fontWeight:900,fontSize:12,letterSpacing:"0.12em",border:"none",borderRadius:12,padding:"13px",cursor:"pointer",textTransform:"uppercase"}}>
        Read Full Paper
      </button>
      <ProgressBar active={index} dark={card.dark}/>
    </div>
  );
  return null;
}

function Dots() {
  return (
    <span style={{display:"inline-flex",gap:5,alignItems:"center"}}>
      {[0,1,2].map(i=>(
        <span key={i} style={{width:7,height:7,borderRadius:"50%",background:"#c4b5fd",display:"inline-block",
          animation:"bounce 0.9s infinite",animationDelay:`${i*0.15}s`}}/>
      ))}
      <style>{`@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}`}</style>
    </span>
  );
}

export default function PaperDrop() {
  const [abstract, setAbstract] = useState("");
  const [cards, setCards] = useState(SAMPLE_CARDS);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [paper, setPaper] = useState(null);
  const [fetching, setFetching] = useState(false);
  const [linkMsg, setLinkMsg] = useState("");

  async function fetchPaper() {
    if (!link.trim() || fetching) return;
    setFetching(true); setLinkMsg(""); setPaper(null);
    try {
      const res = await fetch("/api/paper", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ input: link.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.paper) { setLinkMsg(data.error || "Couldn't find that paper."); return; }
      setPaper(data.paper);
      if (data.paper.abstract) setAbstract(data.paper.abstract);
      else setLinkMsg("Found the paper, but its abstract isn't public. Paste the abstract below.");
    } catch { setLinkMsg("Lookup failed. Try again, or paste the abstract below."); }
    finally { setFetching(false); }
  }

  async function generate() {
    if (!abstract.trim()) return;
    setLoading(true); setErr(""); setActive(0);
    try {
      const res = await fetch("/api/chat", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ abstract, meta: paper ? { title:paper.title, authors:paper.authors, journal:paper.journal, year:paper.year, doi:paper.doi } : undefined }),
      });
      const data = await res.json();
      const text = data.content?.find(b=>b.type==="text")?.text || "";
      const raw = text.replace(/```json|```/g,"");
      const parsed = JSON.parse(raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1));
      if (!Array.isArray(parsed) || parsed.length !== 5) throw new Error("bad cards");
      setCards(parsed); setDone(true);
    } catch { setErr("Could not generate cards. Check your abstract and try again."); }
    finally { setLoading(false); }
  }

  const LABELS = ["Hook","Methods","Finding","So What","Cite"];
  const ok = abstract.trim() && !loading;

  return (
    <div style={{minHeight:"100vh",background:"#07070d",color:"white",fontFamily:"'Inter',system-ui,sans-serif"}}>
      <nav style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 32px",borderBottom:"1px solid rgba(255,255,255,0.05)"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <span style={{fontSize:26}}>💧</span>
          <span style={{fontWeight:900,fontSize:20,letterSpacing:"-0.03em"}}>PaperDrop</span>
        </div>
        <span style={{fontSize:10,fontWeight:700,color:"rgba(255,255,255,0.25)",letterSpacing:"0.2em",textTransform:"uppercase"}}>Beta</span>
      </nav>

      <div style={{maxWidth:980,margin:"0 auto",padding:"52px 24px"}}>
        <div style={{textAlign:"center",marginBottom:52}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:8,background:"rgba(124,58,237,0.12)",border:"1px solid rgba(124,58,237,0.25)",borderRadius:99,padding:"6px 16px",fontSize:11,fontWeight:700,color:"#c4b5fd",letterSpacing:"0.12em",textTransform:"uppercase",marginBottom:22}}>
            AI-Powered Science Translation
          </div>
          <h1 style={{fontSize:42,fontWeight:900,lineHeight:1.2,letterSpacing:"-0.04em",margin:"0 0 14px"}}>
            Turn any paper into a<br/>
            <span style={{background:"linear-gradient(90deg,#a78bfa,#f472b6,#fb923c)",WebkitBackgroundClip:"text",WebkitTextFillColor:"transparent"}}>
              scroll-worthy story.
            </span>
          </h1>
          <p style={{color:"rgba(255,255,255,0.35)",fontSize:16,maxWidth:360,margin:"0 auto",lineHeight:1.65}}>
            Paste a paper link, DOI or abstract. Get a scroll-worthy carousel in seconds.
          </p>
        </div>

        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(300px,1fr))",gap:48,alignItems:"start"}}>
          <div style={{display:"flex",flexDirection:"column",gap:16}}>
            <div>
              <label style={{fontSize:10,fontWeight:900,letterSpacing:"0.2em",color:"rgba(255,255,255,0.3)",textTransform:"uppercase",display:"block",marginBottom:10}}>Paste a paper link or DOI</label>
              <div style={{display:"flex",gap:8}}>
                <input value={link} onChange={e=>{setLink(e.target.value); setPaper(null); setLinkMsg("");}}
                  onKeyDown={e=>{ if (e.key==="Enter") fetchPaper(); }}
                  placeholder="doi.org/..., arxiv.org/abs/..., PubMed or journal link"
                  inputMode="url" autoCapitalize="none" autoCorrect="off"
                  style={{flex:1,minWidth:0,background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",borderRadius:14,padding:"13px 14px",fontSize:13,color:"rgba(255,255,255,0.8)",outline:"none",fontFamily:"inherit"}}
                />
                <button onClick={fetchPaper} disabled={!link.trim() || fetching}
                  style={{padding:"0 18px",borderRadius:14,border:"1px solid rgba(124,58,237,0.4)",background:"rgba(124,58,237,0.18)",color:"#ddd6fe",fontWeight:800,fontSize:12,letterSpacing:"0.08em",textTransform:"uppercase",cursor:link.trim() && !fetching ? "pointer" : "not-allowed"}}>
                  {fetching ? "Finding..." : "Fetch"}
                </button>
              </div>
              {paper && (
                <div style={{marginTop:10,background:"rgba(255,255,255,0.03)",border:"1px solid rgba(255,255,255,0.07)",borderRadius:12,padding:"10px 12px"}}>
                  <p style={{margin:0,fontSize:12,fontWeight:700,color:"rgba(255,255,255,0.8)",lineHeight:1.45}}>{paper.title}</p>
                  <p style={{margin:"4px 0 0",fontSize:11,color:"rgba(255,255,255,0.4)"}}>
                    {[paper.authors?.length ? `${paper.authors[0]}${paper.authors.length>1?" et al.":""}` : "", paper.journal, paper.year].filter(Boolean).join(" · ")}
                  </p>
                </div>
              )}
              {linkMsg && <p style={{color:"#fbbf24",fontSize:12,margin:"8px 0 0"}}>{linkMsg}</p>}
            </div>
            <div style={{textAlign:"center",fontSize:10,fontWeight:800,letterSpacing:"0.2em",color:"rgba(255,255,255,0.2)"}}>OR</div>
            <div>
              <label style={{fontSize:10,fontWeight:900,letterSpacing:"0.2em",color:"rgba(255,255,255,0.3)",textTransform:"uppercase",display:"block",marginBottom:10}}>{paper?.abstract ? "Abstract (fetched, edit if you like)" : "Paste your abstract"}</label>
              <textarea value={abstract} onChange={e=>setAbstract(e.target.value)}
                placeholder="Paste a journal abstract here..."
                rows={9}
                style={{width:"100%",background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",borderRadius:18,padding:"16px",fontSize:13,color:"rgba(255,255,255,0.75)",resize:"none",outline:"none",lineHeight:1.7,boxSizing:"border-box",fontFamily:"inherit"}}
              />
            </div>
            <button onClick={generate} disabled={!ok}
              style={{width:"100%",padding:"15px",borderRadius:18,fontWeight:900,fontSize:13,letterSpacing:"0.15em",textTransform:"uppercase",border:"none",cursor:ok?"pointer":"not-allowed",
                background:ok?"linear-gradient(135deg,#7c3aed,#db2777)":"rgba(124,58,237,0.2)",
                color:"white",boxShadow:ok?"0 0 40px rgba(124,58,237,0.35)":"none",
                display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
              {loading ? <><Dots/><span>Generating...</span></> : "Generate Carousel"}
            </button>
            {err && <p style={{color:"#f87171",fontSize:13,textAlign:"center",margin:0}}>{err}</p>}
            <div style={{display:"flex",flexWrap:"wrap",gap:7}}>
              {["Paste a link","5 swipe cards","Citation included","No made-up numbers"].map(f=>(
                <span key={f} style={{fontSize:11,background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.08)",borderRadius:99,padding:"4px 12px",color:"rgba(255,255,255,0.35)",fontWeight:600}}>{f}</span>
              ))}
            </div>
            {done && (
              <div style={{background:"rgba(124,58,237,0.1)",border:"1px solid rgba(124,58,237,0.2)",borderRadius:14,padding:"13px",textAlign:"center"}}>
                <p style={{margin:0,color:"#c4b5fd",fontSize:13,fontWeight:600}}>Cards generated! Tap through the phone</p>
              </div>
            )}
            <div>
              <p style={{fontSize:10,fontWeight:900,letterSpacing:"0.2em",color:"rgba(255,255,255,0.25)",textTransform:"uppercase",margin:"0 0 10px"}}>Jump to card</p>
              <div style={{display:"flex",gap:6}}>
                {LABELS.map((l,i)=>(
                  <button key={i} onClick={()=>setActive(i)}
                    style={{flex:1,padding:"9px 0",borderRadius:12,fontSize:11,fontWeight:700,border:"none",cursor:"pointer",
                      background:active===i?"linear-gradient(135deg,#7c3aed,#db2777)":"rgba(255,255,255,0.05)",
                      color:active===i?"white":"rgba(255,255,255,0.3)"}}>{l}</button>
                ))}
              </div>
            </div>
          </div>

          <div style={{display:"flex",justifyContent:"center",paddingTop:10}}>
            <div style={{position:"relative"}}>
              <div style={{width:288,height:548,borderRadius:46,background:"#1a1a2e",boxShadow:"0 50px 100px rgba(0,0,0,0.7), inset 0 0 0 1.5px rgba(255,255,255,0.1)",position:"relative"}}>
                <div style={{position:"absolute",top:10,left:"50%",transform:"translateX(-50%)",width:88,height:18,background:"#1a1a2e",borderRadius:99,zIndex:20}}/>
                <div style={{position:"absolute",inset:8,borderRadius:38,overflow:"hidden",background:"#000"}}>
                  <div style={{position:"relative",width:"100%",height:"100%"}}>
                    {cards.map((card,i)=><Card key={i} card={card} active={i===active} index={active}/>)}
                    <button onClick={()=>setActive(Math.max(0,active-1))} style={{position:"absolute",left:0,top:0,width:"45%",height:"100%",background:"transparent",border:"none",cursor:"pointer",zIndex:10}}/>
                    <button onClick={()=>setActive(Math.min(cards.length-1,active+1))} style={{position:"absolute",right:0,top:0,width:"55%",height:"100%",background:"transparent",border:"none",cursor:"pointer",zIndex:10}}/>
                  </div>
                </div>
              </div>
              <div style={{position:"absolute",bottom:-30,left:0,right:0,display:"flex",justifyContent:"center",gap:24,fontSize:11,color:"rgba(255,255,255,0.2)",fontWeight:600}}>
                <span>tap left</span><span>tap right</span>
              </div>
            </div>
          </div>
        </div>

        <div style={{marginTop:84,textAlign:"center",color:"rgba(255,255,255,0.12)",fontSize:11}}>
          PaperDrop - making science scroll-worthy - built with Claude
        </div>
      </div>
    </div>
  );
}
