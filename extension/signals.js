// Live data and the analysis computed from it. No API key: Yahoo Finance's public spark endpoint.

const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];

async function fetchBatch(syms) {
  const q = new URLSearchParams({ symbols: syms.join(","), range: "2y", interval: "1d" });
  let err;
  for (const h of HOSTS) {
    try {
      const r = await fetch(`${h}/v8/finance/spark?${q}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { err = e; }
  }
  throw err;
}

async function fetchAll(symbols) {
  const uniq = [...new Set(symbols)], batches = [];
  for (let i = 0; i < uniq.length; i += 20) batches.push(uniq.slice(i, i + 20));
  const res = await Promise.allSettled(batches.map(fetchBatch));
  const raw = {};
  res.forEach(r => r.status === "fulfilled" && Object.assign(raw, r.value));
  if (!Object.keys(raw).length) throw new Error("No market data came back");
  const out = {};
  for (const [s, v] of Object.entries(raw)) {
    if (!v || !Array.isArray(v.close)) continue;
    const t = [], c = [];
    v.close.forEach((x, i) => { if (x != null) { t.push(v.timestamp[i]); c.push(x); } });
    if (c.length > 5) out[s] = { t, c };
  }
  return out;
}

const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const pct = (a, b) => (b ? (a / b - 1) * 100 : NaN);
const back = (c, n) => c[Math.max(0, c.length - 1 - n)];

function stats(sym, d) {
  const c = d.c, n = c.length, last = c[n - 1], prev = c[n - 2];
  const yld = YIELDS.has(sym);
  const chg = (a, b) => (yld ? (a - b) * 100 : pct(a, b)); // yields: basis points
  const year = new Date().getFullYear();
  const yi = d.t.findIndex(t => new Date(t * 1000).getFullYear() === year);
  const rets = c.slice(-61).map((x, i, a) => (i ? x / a[i - 1] - 1 : null)).slice(1);
  const vol = sd(rets.slice(0, -1));
  let gain = 0, loss = 0;
  for (let i = n - 14; i < n; i++) { const dx = c[i] - c[i - 1]; dx > 0 ? (gain += dx) : (loss -= dx); }
  const ma50 = mean(c.slice(-50)), ma200 = n >= 200 ? mean(c.slice(-200)) : NaN;
  return {
    sym, name: NAMES[sym] || sym, yld, last, closes: c, times: d.t,
    d1: chg(last, prev), w1: chg(last, back(c, 5)), m1: chg(last, back(c, 21)),
    m3: chg(last, back(c, 63)), ytd: yi > 0 ? chg(last, c[yi - 1]) : NaN,
    ma50, ma200, vs50: pct(last, ma50), vs200: pct(last, ma200),
    hi: Math.max(...c.slice(-252)), lo: Math.min(...c.slice(-252)), offHi: pct(last, Math.max(...c.slice(-252))),
    rsi: loss === 0 ? 100 : 100 - 100 / (1 + gain / loss),
    z: vol ? (last / prev - 1) / vol : 0,
    stamp: d.t[n - 1]
  };
}

const squash = (x, k) => Math.tanh(x / k);

function analyze(S) {
  const g = s => S[s];
  const spx = g("^GSPC"), spy = g("SPY") || spx;
  const rel = (s, k = "m1") => (g(s) && spy ? g(s)[k] - spy[k] : NaN);
  const A = {};

  // 1. Trend regime of the S&P 500
  if (spx) {
    const up50 = spx.last > spx.ma50, up200 = spx.last > spx.ma200, golden = spx.ma50 > spx.ma200;
    const dd = spx.offHi;
    A.regime = up50 && up200 && golden ? (dd > -2 ? "Uptrend at highs" : "Uptrend")
      : !up50 && up200 ? "Pullback inside an uptrend"
      : up50 && !up200 ? "Rebound below the long-term trend"
      : golden && dd > -10 ? "Pullback below both averages"
      : dd < -20 ? "Bear market" : dd < -10 ? "Correction" : "Downtrend";
    A.regimeTone = /Uptrend/.test(A.regime) ? 1 : /Pullback|Rebound/.test(A.regime) ? 0 : -1;
  }

  // 2. Risk appetite: does money favour risky over defensive assets this month?
  const comps = [
    ["Small vs large caps", "IWM vs SPY", rel("IWM"), 4],
    ["Discretionary vs staples", "XLY vs XLP", g("XLY") && g("XLP") ? g("XLY").m1 - g("XLP").m1 : NaN, 4],
    ["Chips vs market", "SMH vs SPY", rel("SMH"), 6],
    ["Junk vs quality credit", "HYG vs LQD", g("HYG") && g("LQD") ? g("HYG").m1 - g("LQD").m1 : NaN, 1.5],
    ["Copper vs gold", "HG vs GC", g("HG=F") && g("GC=F") ? g("HG=F").m1 - g("GC=F").m1 : NaN, 6],
    ["Volatility", "VIX level", g("^VIX") ? 20 - g("^VIX").last : NaN, 6],
    ["Crypto", "Bitcoin 1M", g("BTC-USD") ? g("BTC-USD").m1 : NaN, 15]
  ].filter(c => isFinite(c[2])).map(([label, pair, raw, k]) => ({ label, pair, raw, score: squash(raw, k) }));
  A.risk = { comps, score: comps.length ? Math.round(mean(comps.map(c => c.score)) * 100) : 0 };

  // 3. Breadth: is the move broad or carried by a few giants?
  const eq = [...GROUPS.sectors, ...GROUPS.themes, ...GROUPS.megacaps].map(g).filter(x => x && !/=F|-USD/.test(x.sym));
  A.breadth = {
    above50: eq.filter(x => x.last > x.ma50).length, above200: eq.filter(x => x.last > x.ma200).length, n: eq.length,
    sectorsUp: GROUPS.sectors.map(g).filter(x => x && x.last > x.ma50).length,
    ewVsCap1m: g("RSP") && spy ? g("RSP").m1 - spy.m1 : NaN,
    ewVsCap3m: g("RSP") && spy ? g("RSP").m3 - spy.m3 : NaN
  };

  // 4. Sector rotation: relative strength (1M) vs. its recent momentum (1W against the 1M pace)
  A.rotation = GROUPS.sectors.map(g).filter(Boolean).map(x => {
    const rs = x.m1 - spy.m1, mom = (x.w1 - spy.w1) - rs / 4;
    return { ...x, rs, mom, quad: rs >= 0 ? (mom >= 0 ? "Leading" : "Weakening") : (mom >= 0 ? "Improving" : "Lagging") };
  }).sort((a, b) => b.rs - a.rs);

  // 5. Trend radar: themes and assets that are starting to move
  A.trends = [...GROUPS.themes, ...GROUPS.sectors, ...GROUPS.megacaps].map(g).filter(Boolean).map(x => {
    const r1w = x.w1 - spy.w1, r1m = x.m1 - spy.m1, r3m = x.m3 - spy.m3;
    let tag, why, heat;
    if (x.offHi > -2 && x.last > x.ma50) { tag = "At 52-week high"; why = `within ${Math.abs(x.offHi).toFixed(1)}% of its high and above its 50-day average`; heat = 3; }
    else if (r3m < -5 && r1w > 2.5) { tag = "Rebound attempt"; why = `lagged the S&P by ${Math.abs(r3m).toFixed(0)} pts over 3 months, beat it by ${r1w.toFixed(1)} pts this week`; heat = 2; }
    else if (r1w > 1 && r1m > 0 && r1w > r1m / 4 + 1) { tag = "Accelerating"; why = `ahead of the S&P by ${r1m.toFixed(1)} pts this month and gaining speed this week`; heat = 3; }
    else if (x.last < x.ma200 && x.m1 < -5 && r1m < -3) { tag = "Breaking down"; why = `below its 200-day average, ${x.m1.toFixed(1)}% this month`; heat = -3; }
    else if (r1m > 2 && r1w < -1.5) { tag = "Fading"; why = `a strong month (+${r1m.toFixed(1)} pts vs S&P) but slipping this week`; heat = -1; }
    else if (r3m > 3 && x.last > x.ma50) { tag = "Steady leader"; why = `${r3m.toFixed(1)} pts ahead of the S&P over 3 months`; heat = 1; }
    else return null;
    return { ...x, r1w, r1m, r3m, tag, why, heat, rank: Math.abs(r1w) + Math.abs(r1m) / 2 + Math.abs(heat) };
  }).filter(Boolean).sort((a, b) => b.rank - a.rank).slice(0, 10);

  // 6. Unusual moves today (versus each asset's own 60-day volatility)
  A.unusual = Object.values(S).filter(x => Math.abs(x.z) >= 2 && !x.yld).sort((a, b) => Math.abs(b.z) - Math.abs(a.z)).slice(0, 8);

  // 7. Rates and dollar
  const t10 = g("^TNX"), t3m = g("^IRX"), dxy = g("DX-Y.NYB");
  A.rates = t10 && t3m ? { curve: (t10.last - t3m.last) * 100, t10, t3m, t30: g("^TYX"), t5: g("^FVX"), dxy } : null;

  A.narrative = narrate(A, S);
  return A;
}

const f1 = x => (x > 0 ? "+" : "") + x.toFixed(1);

function narrate(A, S) {
  const out = [], spx = S["^GSPC"], vix = S["^VIX"];
  if (spx) out.push(`S&P 500 trend: ${A.regime.toLowerCase()}. It is ${Math.abs(spx.offHi).toFixed(1)}% below its 52-week high, ${spx.vs50 >= 0 ? "above" : "below"} its 50-day average and ${spx.vs200 >= 0 ? "above" : "below"} its 200-day.`);
  const b = A.breadth;
  if (isFinite(b.ewVsCap1m)) out.push(b.ewVsCap1m > 1 ? `Participation is broadening: the equal-weight S&P has beaten the cap-weighted index by ${b.ewVsCap1m.toFixed(1)} pts this month, so the typical stock is doing better than the giants.`
    : b.ewVsCap1m < -1 ? `Leadership is narrow: the cap-weighted index is ${Math.abs(b.ewVsCap1m).toFixed(1)} pts ahead of the equal-weight version this month, so a handful of large names are doing the lifting.`
    : `Breadth is balanced: equal-weight and cap-weight S&P are within a point of each other this month.`);
  out.push(`${b.sectorsUp} of 11 sectors and ${b.above50} of ${b.n} tracked stocks and ETFs sit above their 50-day averages.`);
  const r = A.risk.score;
  const best = [...A.risk.comps].sort((a, c) => c.score - a.score)[0], worst = [...A.risk.comps].sort((a, c) => a.score - c.score)[0];
  out.push(`Risk appetite reads ${r > 25 ? "strong" : r > 5 ? "mildly positive" : r > -5 ? "neutral" : r > -25 ? "cautious" : "defensive"} (${r > 0 ? "+" : ""}${r}). ${best ? `${best.label} is the most risk-on signal` : ""}${worst ? `; ${worst.label.toLowerCase()} is the most risk-off.` : "."}`);
  const lead = A.rotation[0], lag = A.rotation[A.rotation.length - 1], imp = A.rotation.filter(x => x.quad === "Improving");
  if (lead) out.push(`${lead.name} leads the sectors (${f1(lead.rs)} pts vs the S&P over a month) and ${lag.name} lags (${f1(lag.rs)}).${imp.length ? ` Turning up from behind: ${imp.map(x => x.name).join(", ")}.` : ""}`);
  if (A.rates) out.push(`The 10-year Treasury yields ${A.rates.t10.last.toFixed(2)}% (${f1(A.rates.t10.w1)} bp this week); the 10Y minus 3M curve is ${A.rates.curve > 0 ? "positive" : "inverted"} at ${Math.round(A.rates.curve)} bp${A.rates.dxy ? `, and the dollar is ${f1(A.rates.dxy.m1)}% over the month` : ""}.`);
  if (vix) out.push(`The VIX is ${vix.last.toFixed(1)}, ${vix.last < 15 ? "a calm reading" : vix.last < 20 ? "near its long-run norm" : vix.last < 30 ? "elevated" : "a stress reading"}, and ${f1(vix.m1)}% over the month.`);
  return out;
}
