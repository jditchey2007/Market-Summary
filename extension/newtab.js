{
const $ = id => document.getElementById(id);
const hasChrome = typeof chrome !== "undefined" && chrome.storage?.local;
const store = {
  async get(k) {
    try { return hasChrome ? (await chrome.storage.local.get(k))[k] : JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; }
  },
  async set(k, v) {
    try { hasChrome ? await chrome.storage.local.set({ [k]: v }) : localStorage.setItem(k, JSON.stringify(v)); } catch {}
  }
};

// Tiny DOM builder: text is always set as text, never parsed as HTML.
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k));
  return e;
}
const SVG = "http://www.w3.org/2000/svg";
function s(tag, props, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(props || {})) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}
const safeUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };

// ---------- formatting ----------
const sign = x => (x > 0 ? "+" : x < 0 ? "−" : "");
const fmtPrice = (x, yld) => yld ? x.toFixed(2) + "%" :
  x >= 1000 ? x.toLocaleString("en-US", { maximumFractionDigits: 0 }) : x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtChg = (x, yld) => !isFinite(x) ? "–" : yld ? `${sign(x)}${Math.abs(x).toFixed(0)} bp` : `${sign(x)}${Math.abs(x).toFixed(2)}%`;
const fmtPts = x => !isFinite(x) ? "–" : `${sign(x)}${Math.abs(x).toFixed(1)}`;
const cls = x => (x > 0 ? "up" : x < 0 ? "dn" : "");
const ago = ms => { const m = Math.round(ms / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };

// ---------- market clock (New York) ----------
function nyNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute, wd: p.weekday };
}
function marketState() {
  const n = nyNow(), weekend = n.wd === "Sat" || n.wd === "Sun";
  if (weekend || HOLIDAYS.has(n.date)) return { open: false, label: weekend ? "Closed for the weekend" : "Closed for a holiday" };
  if (n.min >= 570 && n.min < 960) return { open: true, label: "Market open" };
  if (n.min >= 240 && n.min < 570) return { open: false, label: "Pre-market" };
  if (n.min >= 960 && n.min < 1200) return { open: false, label: "After hours" };
  return { open: false, label: "Market closed" };
}
function paintClock() {
  $("date").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const m = marketState();
  $("status").textContent = m.label;
  $("status").className = "pill" + (m.open ? " open" : "");
}

// ---------- settings ----------
async function settings() {
  const d = (await store.get("settings")) || {};
  return { repo: d.repo || DEFAULT_REPO, branch: d.branch || "main", path: d.path || "data/brief.json", token: d.token || "", watch: d.watch || [] };
}

// ---------- charts ----------
function spark(closes, up) {
  const svg = s("svg", { viewBox: "0 0 100 30", preserveAspectRatio: "none", "aria-hidden": "true" });
  const c = closes.slice(-63), lo = Math.min(...c), hi = Math.max(...c), k = hi - lo || 1;
  const d = c.map((x, i) => `${i ? "L" : "M"}${(i / (c.length - 1) * 100).toFixed(2)},${(28 - (x - lo) / k * 26).toFixed(2)}`).join("");
  svg.append(s("path", { d, fill: "none", stroke: up ? "var(--up)" : "var(--dn)", "stroke-width": "1.5", "vector-effect": "non-scaling-stroke" }));
  return svg;
}

function rolling(c, n) { return c.map((_, i) => (i + 1 < n ? null : c.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n)); }

let spxData = null;
function drawSpx() {
  const svg = $("spxchart"); if (!spxData) return;
  svg.replaceChildren();
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  const N = Math.min(252, spxData.c.length), cut = a => a.slice(-N);
  const c = cut(spxData.c), t = cut(spxData.t), ma50 = cut(rolling(spxData.c, 50)), ma200 = cut(rolling(spxData.c, 200));
  const all = c.concat(ma50.filter(Boolean), ma200.filter(Boolean));
  const lo = Math.min(...all), hi = Math.max(...all), pad = (hi - lo) * .06;
  const L = 52, R = 64, T = 8, B = 24;
  const x = i => L + i / (c.length - 1) * (W - L - R), y = v => T + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
  const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / 3)));
  const st = [1, 2, 5, 10].map(m => m * step).find(v => (hi - lo) / v <= 5);
  for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) {
    svg.append(s("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), stroke: "var(--line)" }));
    svg.append(s("text", { x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v.toLocaleString("en-US")));
  }
  let lastM = -1;
  t.forEach((ts, i) => {
    const d = new Date(ts * 1000), m = d.getMonth();
    if (m !== lastM && lastM !== -1 && m % 2 === 0 && x(i) < W - R - 20) svg.append(s("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, d.toLocaleDateString(undefined, { month: "short" })));
    lastM = m;
  });
  const path = (arr, attrs) => {
    const d = arr.map((v, i) => v == null ? "" : `${arr[i - 1] == null ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
    svg.append(s("path", { d, fill: "none", ...attrs }));
  };
  path(ma200, { stroke: "var(--muted)", "stroke-width": 1.5, "stroke-dasharray": "5 4" });
  path(ma50, { stroke: "var(--muted)", "stroke-width": 1.5 });
  path(c, { stroke: "var(--ink)", "stroke-width": 2.25 });
  const n = c.length - 1, ends = [["S&P 500", c[n], "var(--ink)"], ["50-day", ma50[n], "var(--muted)"], ["200-day", ma200[n], "var(--muted)"]].filter(e => e[1]);
  ends.sort((a, b) => y(a[1]) - y(b[1]));
  let prevY = -99;
  for (const [lab, v] of ends) { const yy = Math.max(y(v) + 4, prevY + 14); prevY = yy; svg.append(s("text", { x: W - R + 6, y: yy, style: lab === "S&P 500" ? "fill:var(--ink);font-weight:600" : "" }, lab)); }
  svg.append(s("circle", { cx: x(n), cy: y(c[n]), r: 4, fill: "var(--ink)" }));
}
new ResizeObserver(drawSpx).observe($("spxchart"));

function rotationChart(rows) {
  const svg = s("svg", { id: "rot", role: "img", "aria-label": "Sector rotation: relative strength against momentum" });
  const draw = () => {
    svg.replaceChildren();
    const W = svg.clientWidth, H = svg.clientHeight; if (!W) return;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const mx = Math.max(2, ...rows.map(r => Math.abs(r.rs))) * 1.15, my = Math.max(1, ...rows.map(r => Math.abs(r.mom))) * 1.2;
    const x = v => W / 2 + v / mx * (W / 2 - 10), y = v => H / 2 - v / my * (H / 2 - 14);
    svg.append(s("rect", { x: W / 2, y: 0, width: W / 2, height: H / 2, fill: "var(--mint)", opacity: .35 }));
    svg.append(s("line", { x1: 0, x2: W, y1: H / 2, y2: H / 2, stroke: "var(--line)" }));
    svg.append(s("line", { x1: W / 2, x2: W / 2, y1: 0, y2: H, stroke: "var(--line)" }));
    [["Improving", 6, 16, "start"], ["Leading", W - 6, 16, "end"], ["Lagging", 6, H - 6, "start"], ["Weakening", W - 6, H - 6, "end"]]
      .forEach(([t, xx, yy, a]) => svg.append(s("text", { x: xx, y: yy, "text-anchor": a, class: "q" }, t)));
    const placed = [];
    for (const r of rows) {
      const cx = x(r.rs), cy = y(r.mom);
      svg.append(s("circle", { cx, cy, r: 4.5, fill: r.rs >= 0 ? "var(--up)" : "var(--dn)" }));
      let ly = cy - 8; while (placed.some(p => Math.abs(p.y - ly) < 13 && Math.abs(p.x - cx) < 80)) ly += 13;
      placed.push({ x: cx, y: ly });
      const right = cx < W - 90;
      svg.append(s("text", { x: right ? cx + 8 : cx - 8, y: ly + 4, "text-anchor": right ? "start" : "end" }, r.name));
    }
  };
  const ro = new ResizeObserver(draw); ro.observe(svg);
  return svg;
}

// ---------- rendering: live data ----------
function renderLive(S, fetchedAt) {
  const spx = S["^GSPC"];
  if (spx) {
    $("spx").textContent = fmtPrice(spx.last);
    $("spxchg").textContent = `${fmtChg(spx.d1)} today`;
    spxData = { c: spx.closes, t: spx.times }; drawSpx();
    $("periods").replaceChildren(...[["1 week", spx.w1], ["1 month", spx.m1], ["3 months", spx.m3], ["Year to date", spx.ytd], ["From 52-wk high", spx.offHi]]
      .map(([l, v]) => h("div", null, h("b", { class: cls(v), text: fmtChg(v) }), l)));
  }
  $("strip").replaceChildren(...GROUPS.strip.map(k => S[k]).filter(Boolean).map(x =>
    h("div", { class: "tick" }, h("div", { class: "n", text: x.name }), h("div", { class: "p", text: fmtPrice(x.last, x.yld) }),
      h("div", { class: "c " + cls(x.sym === "^VIX" ? -x.d1 : x.d1), text: fmtChg(x.d1, x.yld) }), spark(x.closes, (x.closes.at(-1) >= x.closes.at(-63)) !== (x.sym === "^VIX")))));

  const A = analyze(S);
  $("regime").textContent = A.regime ? `Trend: ${A.regime}` : "";
  $("updated").textContent = `Prices ${ago(Date.now() - fetchedAt)}`;
  $("updated").title = new Date(fetchedAt).toLocaleString();

  const body = [];
  body.push(h("h3", { text: "The market right now" }), h("ul", { class: "narr" }, A.narrative.map(t => h("li", { text: t }))));

  const r = A.risk;
  body.push(h("h3", { text: "Risk appetite" }),
    h("div", { class: "score " + cls(r.score), text: `${r.score > 0 ? "+" : ""}${r.score}` }),
    h("div", { class: "gauge" }, h("i", { style: `left:${50 + r.score / 2}%` })),
    h("div", { class: "gscale" }, h("span", { text: "Defensive" }), h("span", { text: "Neutral" }), h("span", { text: "Risk-on" })),
    h("div", { class: "bars" }, r.comps.map(c => {
      const w = Math.abs(c.score) * 50;
      return h("div", { class: "bar", title: c.pair }, h("span", { text: c.label }),
        h("div", { class: "tr" }, h("span", { class: c.score < 0 ? "neg" : "", style: c.score < 0 ? `right:50%;width:${w}%` : `left:50%;width:${w}%` })),
        h("span", { class: "v " + cls(c.score), text: `${c.score > 0 ? "+" : ""}${Math.round(c.score * 100)}` }));
    })),
    h("p", { class: "meta", text: "Each bar compares a risky asset with a safer one over the past month, scaled from −100 to +100." }));

  const b = A.breadth;
  body.push(h("h3", { text: "Breadth" }), h("div", { class: "kv" },
    h("div", null, h("b", { text: `${b.sectorsUp}/11` }), "sectors above 50-day"),
    h("div", null, h("b", { text: `${b.above200}/${b.n}` }), "tracked names above 200-day"),
    h("div", null, h("b", { class: cls(b.ewVsCap1m), text: fmtPts(b.ewVsCap1m) }), "equal-weight vs S&P, 1M pts")));

  body.push(h("h3", { text: "Sector rotation" }),
    h("p", { class: "meta", text: "Right means beating the S&P over the past month. Up means that edge is growing this week." }),
    rotationChart(A.rotation),
    h("div", { class: "scroll" }, table(["Sector", "1W vs S&P", "1M vs S&P", "3M vs S&P", "Phase"],
      A.rotation.map(x => [x.name, pts(x.w1 - S.SPY.w1), pts(x.rs), pts(x.m3 - S.SPY.m3), x.quad]))));

  body.push(h("h3", { text: "Trend radar" }), h("p", { class: "meta", text: "Themes, sectors and mega caps whose behaviour stands out against the S&P right now." }),
    A.trends.length ? A.trends.map(x => h("div", { class: "trend" },
      h("div", { class: "hd" }, h("b", { text: x.name }), h("span", { class: "tag " + (x.heat >= 2 ? "hot" : x.heat <= -2 ? "cold" : ""), text: x.tag }), h("span", { class: "tk", text: x.sym })),
      h("p", { text: `${x.name} is ${x.why}. 1W ${fmtChg(x.w1)}, 1M ${fmtChg(x.m1)}, 3M ${fmtChg(x.m3)}; RSI ${x.rsi.toFixed(0)}.` }))) : h("p", { class: "muted", text: "Nothing stands out today." }));

  if (A.unusual.length) body.push(h("h3", { text: "Unusual moves today" }),
    h("p", { class: "meta", text: "Moves at least twice the asset's typical daily swing over the past 60 days." }),
    h("div", { class: "scroll" }, table(["Asset", "Today", "Size vs normal"], A.unusual.map(x => [x.name, chg(x.d1, x.yld), `${Math.abs(x.z).toFixed(1)}×`]))));

  if (A.rates) {
    const R = A.rates;
    body.push(h("h3", { text: "Rates and the dollar" }), h("div", { class: "kv" },
      h("div", null, h("b", { text: fmtPrice(R.t10.last, true) }), `10-year, ${fmtChg(R.t10.m1, true)} 1M`),
      h("div", null, h("b", { class: cls(R.curve), text: `${Math.round(R.curve)} bp` }), "10Y minus 3M curve"),
      R.dxy ? h("div", null, h("b", { text: R.dxy.last.toFixed(1) }), `dollar index, ${fmtChg(R.dxy.m1)} 1M`) : null));
  }

  body.push(h("h3", { text: "Mega caps" }), h("div", { class: "scroll" }, table(["Stock", "Price", "Today", "1M", "3M", "vs 200-day"],
    GROUPS.megacaps.map(k => S[k]).filter(Boolean).map(x => [x.name, fmtPrice(x.last), chg(x.d1), chg(x.m1), chg(x.m3), chg(x.vs200)]))));

  const watch = (window.__watch || []).map(k => S[k]).filter(Boolean);
  if (watch.length) body.push(h("h3", { text: "Your watchlist" }), h("div", { class: "scroll" }, table(["Ticker", "Price", "Today", "1M", "YTD", "RSI"],
    watch.map(x => [x.sym, fmtPrice(x.last, x.yld), chg(x.d1, x.yld), chg(x.m1, x.yld), chg(x.ytd, x.yld), x.rsi.toFixed(0)]))));

  $("live-body").replaceChildren(...body.flat());
}
const chg = (v, y) => h("span", { class: cls(v), text: fmtChg(v, y) });
const pts = v => h("span", { class: cls(v), text: fmtPts(v) });
function table(head, rows) {
  return h("table", null, h("thead", null, h("tr", null, head.map(x => h("th", { text: x })))),
    h("tbody", null, rows.map(r => h("tr", null, r.map(c => h("td", null, c))))));
}

// ---------- rendering: the written brief ----------
function renderBrief(B, from) {
  if (!B) { $("brief-body").replaceChildren(h("p", { class: "muted", text: "No brief yet. Prices and live signals still work." })); return; }
  const at = Date.parse(B.generated_at);
  $("headline").textContent = B.headline || "";
  $("summary").textContent = B.summary || "";
  $("briefmeta").textContent = `Brief written ${isFinite(at) ? ago(Date.now() - at) : ""}${B.as_of ? ` · data as of ${B.as_of}` : ""}${from === "bundled" ? " · offline copy" : ""}`;
  const out = [];
  const n = nyNow(), weekday = !/Sat|Sun/.test(n.wd);
  if (isFinite(at) && Date.now() - at > (weekday && n.min > 600 ? 30 : 80) * 3600e3)
    out.push(h("p", { class: "stale", text: `This brief is from ${new Date(at).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}. A newer one hasn't arrived yet; the live signals on the right are current.` }));
  if (B.stance) out.push(h("p", null, h("b", { text: `Stance: ${B.stance.label}. ` }), B.stance.why || ""));
  for (const sec of B.sections || []) {
    out.push(h("h3", { text: sec.title }));
    (sec.paragraphs || []).forEach(p => out.push(h("p", { text: p })));
    if (sec.bullets?.length) out.push(h("ul", null, sec.bullets.map(t => h("li", { text: t }))));
  }
  if (B.trends?.length) {
    out.push(h("h3", { text: "Trends popping up" }));
    B.trends.forEach(t => out.push(h("div", { class: "trend" },
      h("div", { class: "hd" }, h("b", { text: t.name }), t.signal ? h("span", { class: "tag " + (t.signal === "up" ? "hot" : t.signal === "down" ? "cold" : ""), text: t.signal === "up" ? "Building" : t.signal === "down" ? "Unwinding" : "Watch" }) : null,
        t.tickers?.length ? h("span", { class: "tk", text: t.tickers.join(" · ") }) : null),
      t.evidence ? h("p", { text: t.evidence }) : null, t.read ? h("p", null, h("b", { text: "Read: " }), t.read) : null)));
  }
  if (B.catalysts?.length) out.push(h("h3", { text: "Catalysts ahead" }), h("dl", { class: "cal" }, B.catalysts.flatMap(c => [h("dt", { text: c.date }), h("dd", null, h("b", { text: c.event }), c.why ? ` ${c.why}` : "")])));
  if (B.risks?.length) out.push(h("h3", { text: "Risks to watch" }), h("ul", null, B.risks.map(r => h("li", null, h("b", { text: r.risk }), r.watch ? ` What would confirm it: ${r.watch}` : ""))));
  if (B.sources?.length) out.push(h("h3", { text: "Sources" }), h("ol", { class: "src" }, B.sources.map(x => { const u = safeUrl(x.url); return h("li", null, u ? h("a", { href: u, target: "_blank", rel: "noopener", text: x.title || u }) : x.title); })));
  $("brief-body").replaceChildren(...out);
}

async function fetchBrief(cfg) {
  if (!cfg.repo) throw new Error("no repo set");
  const url = cfg.token ? `https://api.github.com/repos/${cfg.repo}/contents/${cfg.path}?ref=${encodeURIComponent(cfg.branch)}`
    : `https://raw.githubusercontent.com/${cfg.repo}/${cfg.branch}/${cfg.path}?t=${Math.floor(Date.now() / 300000)}`;
  const r = await fetch(url, { cache: "no-store", headers: cfg.token ? { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github.raw+json" } : {} });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function loadBrief(cfg) {
  const cached = await store.get("brief");
  if (cached) renderBrief(cached.b, cached.from);
  if (cached && Date.now() - cached.at < 10 * 60e3) return;
  let b, from = "remote";
  try { b = await fetchBrief(cfg); } catch { from = "bundled"; }
  if (!b) { if (cached) return; try { b = await (await fetch("brief.json")).json(); } catch { b = null; } }
  if (b) { await store.set("brief", { b, from, at: Date.now() }); renderBrief(b, from); }
  else renderBrief(null);
}

// ---------- prices ----------
let busy = false;
async function loadPrices(force, watch) {
  const cached = await store.get("snap");
  const toStats = raw => Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, stats(k, v)]));
  if (cached && !force) renderLive(toStats(cached.raw), cached.at);
  const ttl = marketState().open ? 60e3 : 15 * 60e3;
  if (busy || (!force && cached && Date.now() - cached.at < ttl)) return;
  busy = true; $("refresh").disabled = true;
  try {
    const raw = await fetchAll([...Object.values(GROUPS).flat(), ...watch]);
    await store.set("snap", { raw, at: Date.now() });
    renderLive(toStats(raw), Date.now());
  } catch (e) {
    $("updated").textContent = cached ? `Showing saved prices (${ago(Date.now() - cached.at)}); live update failed` : "Couldn't reach the price feed";
    $("updated").className = "err";
    if (!cached) $("live-body").replaceChildren(h("p", { class: "err", text: `Live prices are unavailable right now (${e.message}). Check your connection and press Refresh.` }));
  } finally { busy = false; $("refresh").disabled = false; }
}

// ---------- boot ----------
(async () => {
  paintClock();
  const cfg = await settings();
  window.__watch = cfg.watch;
  loadBrief(cfg);
  await loadPrices(false, cfg.watch);
  $("refresh").addEventListener("click", () => { $("updated").className = ""; loadPrices(true, cfg.watch); });
  setInterval(() => { paintClock(); if (document.visibilityState === "visible" && marketState().open) loadPrices(false, cfg.watch); }, 60e3);
  $("search").addEventListener("submit", e => {
    e.preventDefault();
    const text = $("q").value.trim(); if (!text) return;
    if (typeof chrome !== "undefined" && chrome.search?.query) chrome.search.query({ text, disposition: "CURRENT_TAB" });
    else location.href = "https://www.google.com/search?q=" + encodeURIComponent(text);
  });
})();
}
