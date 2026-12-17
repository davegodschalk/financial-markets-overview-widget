// Market overview: 9 markets (price, 1-day change, gap to the 52-week high, 52-week range) and CNN Fear & Greed.
// Euro values: US listings are converted with the live EUR/USD rate; German listings are already in euros. The newest quote wins.
const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o });
  return { ground, well, ink, gray, accent, muted, t,
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } };
};
const P = (light, dark) => ({ light, dark });
const { t, gray, muted, ink, root } = system();
const UP = P("#1E7B34", "#4CD964"), DOWN = P("#C0392B", "#FF6B5E"), TRACK = { color: ink, opacity: 0.18 };

const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/";
const CNN = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata/";
const HEAD = { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", "Accept": "application/json" };
// kind: idx (index, live), fut (CME futures, 10 min), brent (ICE futures), us (US listing, live, shown in euros), de (Xetra 9:00-17:30 or Frankfurt 8:00-22:00, 15 min, euros), fx
const MARKETS = [
  { key: "spx", name: "S&P 500", from: [{ s: "^GSPC", kind: "idx" }, { s: "ES=F", kind: "fut" }] },
  { key: "ndx", name: "Nasdaq-100", from: [{ s: "^NDX", kind: "idx" }, { s: "NQ=F", kind: "fut" }] },
  { key: "all", name: "FTSE All Cap", from: [{ s: "VT", kind: "us" }, { s: "VGLA.DE", kind: "de" }] },   // Xetra: Vanguard FTSE Global All-Cap (since Aug 2026, so its 52 weeks are shorter until Aug 2027)
  { key: "em", name: "MSCI EM", from: [{ s: "EEM", kind: "us" }, { s: "XMME.DE", kind: "de" }, { s: "XMME.F", kind: "de" }] },   // Xtrackers MSCI Emerging Markets, Xetra and Frankfurt
  { key: "goog", name: "Alphabet", from: [{ s: "GOOGL", kind: "us" }, { s: "ABEA.DE", kind: "de" }, { s: "ABEA.F", kind: "de" }] },
  { key: "sap", name: "SAP", from: [{ s: "SAP.DE", kind: "de" }, { s: "SAP.F", kind: "de" }, { s: "SAP", kind: "us" }] },
  { key: "meta", name: "Meta", from: [{ s: "META", kind: "us" }, { s: "FB2A.DE", kind: "de" }, { s: "FB2A.F", kind: "de" }] },
  { key: "brent", name: "Brent", from: [{ s: "BZ=F", kind: "brent" }] },
  { key: "fx", name: "EUR/USD", from: [{ s: "EURUSD=X", kind: "fx" }] },
];
const TAG = { idx: "", us: "", fx: "", de: "15m", fut: "F", brent: "F", post: "AH" };   // no tag: real time. F: futures (about 10 min late). AH: US after-hours

// 2 reads: 1 year of daily closes (52 weeks), and today's view, whose previous close is Yahoo's own (for futures: the last settlement).
// US listings read today in 5-minute steps with extended hours: a trade after the close (until 2:00 Berlin) is the newest price. Pre-market is left out.
async function chart(sym, us, now) {
  const get = async q => {
    const r = await fetch(YAHOO + encodeURIComponent(sym) + q, { headers: HEAD });
    if (!r.ok) throw new Error("HTTP " + r.status + " for chart " + sym + ": " + (await r.text()).slice(0, 200));
    const x = (await r.json())?.chart?.result?.[0];
    if (!x?.meta || !(x.meta.regularMarketPrice > 0)) throw new Error("No price for " + sym);
    return x;
  };
  const [x, d] = await Promise.all([get("?range=1y&interval=1d"), get(us ? "?range=1d&interval=5m&includePrePost=true" : "?range=1d&interval=1d")]), m = d.meta;
  const ts = x.timestamp || [], c = x.indicators?.quote?.[0]?.close || [], pts = [];
  ts.forEach((s, i) => { if (c[i] > 0) pts.push([s * 1000, c[i]]); });
  const prev = [m.chartPreviousClose, m.previousClose].find(v => v > 0) ?? null;
  let price = m.regularMarketPrice, time = (m.regularMarketTime || 0) * 1000, post = false;
  const start = m.currentTradingPeriod?.regular?.start, end = m.currentTradingPeriod?.regular?.end, bt = d.timestamp || [], bc = d.indicators?.quote?.[0]?.close || [];
  const open = start && end ? now >= start * 1000 && now < end * 1000 : true;   // is the main session running now
  if (us && end) for (let i = bt.length - 1; i >= 0; i--) {
    if (!(bc[i] > 0)) continue;
    if (bt[i] >= end && bt[i] * 1000 > time) { price = bc[i]; time = (bt[i] + 300) * 1000; post = true; }
    break;
  }
  return { price, time, zone: m.exchangeTimezoneName || "UTC", pts, prev, post, open };
}
// EUR/USD at a moment: the last daily close on or before it.
const rateAt = (fx, ms) => { let v = fx.pts.length ? fx.pts[0][1] : fx.price; for (const [at, c] of fx.pts) { if (at > ms) break; v = c; } return v; };
function stats(s, fx) {
  const conv = (v, ms) => (fx ? v / rateAt(fx, ms) : v), pts = s.pts, last = pts[pts.length - 1];
  const prevPt = last && dayOf(last[0], s.zone) >= dayOf(s.time, s.zone) ? pts[pts.length - 2] : last;
  const price = fx ? s.price / fx.price : s.price;
  const prev = s.prev > 0 ? (fx ? s.prev / (fx.prev > 0 ? fx.prev : rateAt(fx, s.time - DAY)) : s.prev) : prevPt ? conv(prevPt[1], prevPt[0]) : null;
  const year = pts.filter(p => p[0] >= s.time - 365 * DAY).map(p => conv(p[1], p[0])).concat(price);
  const hi = Math.max(...year), lo = Math.min(...year);
  return { price, pct: prev > 0 ? (price / prev - 1) * 100 : null, off: (price / hi - 1) * 100, pos: hi > lo ? (price - lo) / (hi - lo) : 1, time: s.time };
}
async function fearGreed(now) {
  const r = await fetch(CNN + new Date(now - 35 * DAY).toISOString().slice(0, 10), { headers: { ...HEAD, "Referer": "https://edition.cnn.com/" } });
  if (!r.ok) throw new Error("HTTP " + r.status + " for fear and greed: " + (await r.text()).slice(0, 200));
  const j = await r.json(), f = j?.fear_and_greed;
  if (!(f?.score >= 0)) throw new Error("No fear and greed score");
  const gap = v => (v >= 0 ? Math.round(f.score) - Math.round(v) : null);
  const hist = (j.fear_and_greed_historical?.data || []).map(p => p?.y).filter(v => v >= 0).slice(-30).map(Math.round);
  return { score: Math.round(f.score), rating: String(f.rating || ""), d1: gap(f.previous_close), d7: gap(f.previous_1_week), hist };
}

// Words and numbers
const num = (v, digits, locale) => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v);
const pctText = (v, locale, d = 1) => (v == null || !isFinite(v) ? "\u2013" : Math.abs(v) < 0.5 * 10 ** -d ? num(0, d, locale) + "%" : (v > 0 ? "+" : "\u2212") + num(Math.abs(v), d, locale) + "%");
const priceText = (m, r, locale) => {
  if (!r) return "\u2013";
  const sign = m.key === "brent" ? "$" : r.kind === "us" || r.kind === "de" || r.kind === "post" ? "\u20AC" : "";
  return sign + num(r.price, m.key === "fx" ? 4 : r.price >= 1000 ? 0 : r.price < 10 ? 3 : 2, locale);
};
const tagText = (r, now) => (!r ? "" : now - r.time > 45 * 60000 ? "closed" : TAG[r.kind]);
const moodWord = s => { const w = s.replace(/_/g, " ").trim(); return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""; };
const moodColor = s => (/fear/i.test(s) ? DOWN : /greed/i.test(s) ? UP : gray);
const signed = v => (v == null ? "\u2013" : v > 0 ? "+" + v : v < 0 ? "\u2212" + Math.abs(v) : "0");
const tone = v => (v > 0 ? UP : v < 0 ? DOWN : gray);

// Parts
const range = (pos, w) => ZStack({ align: "leading", width: w, height: 12, label: "52-week range, " + Math.round(pos * 100) + "% of the way up" },
  Capsule({ fill: TRACK, height: 2, width: w }), Circle({ fill: ink, width: 8, height: 8, offset: { x: Math.max(0, Math.min(1, pos)) * (w - 8) } }));
// With a bar (large): "52 weeks" stands over the gap to the high and the range bar together.
const head = c => HStack({ spacing: c.gap, height: c.head, maxWidth: "infinity", padding: { bottom: 6 } },
  Spacer({ minLength: 0 }), t("1 day", 13, "regular", { color: gray, width: c.d1, frameAlign: "trailing" }),
  c.bar ? t("52 weeks", 13, "regular", { color: gray, width: c.hi + c.gap + c.bar, frameAlign: "trailing" }) : t("52w hi", 13, "regular", { color: gray, width: c.hi, frameAlign: "trailing" }));
// A closed market shows a small moon in place of its tag, so the row keeps its width at night.
const row = (m, r, ctx, c) => { const tag = tagText(r, ctx.now);
  return HStack({ spacing: c.gap, height: c.h, maxWidth: "infinity" },
    HStack({ spacing: 4, maxWidth: "infinity", frameAlign: "leading" }, t(m.name, 13, "regular"),
      !tag || c.tags === false ? null : tag === "closed" ? Icon("moon", { font: 17, color: muted, label: "Market closed" }) : t(tag, 13, "regular", { color: muted, fixedSize: true })),
    c.price ? t(priceText(m, r, ctx.locale), 13, "regular", { width: c.price, frameAlign: "trailing", monospacedDigit: true, contentTransition: "numericText" }) : null,
    t(pctText(r?.pct, ctx.locale), 13, "semibold", { color: tone(r?.pct ?? 0), width: c.d1, frameAlign: "trailing", monospacedDigit: true, contentTransition: "numericText" }),
    c.hi ? t(pctText(r?.off, ctx.locale, c.bar ? 0 : 1), 13, "regular", { color: gray, width: c.hi, frameAlign: "trailing", monospacedDigit: true }) : null,
    c.bar ? (r ? range(r.pos, c.bar) : Spacer({ minLength: c.bar, maxWidth: c.bar })) : null); };
// c.breaks: a thin line after these rows (indices | stocks | Brent and EUR/USD)
const table = (ctx, list, c) => VStack({ spacing: 0, maxWidth: "infinity" }, c.head ? head(c) : null,
  list.flatMap(m => [row(m, ctx.state.rows[m.key], ctx, c), c.breaks?.includes(m.key) ? Divider({ padding: { vertical: 2 } }) : null]));
const refresh = () => Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "Refresh", font: 17, color: gray, width: 32, height: 32, frameAlign: "trailing" }));
const moodLine = (ctx, big) => { const f = ctx.state.fg;
  return HStack({ spacing: 6, height: 32, maxWidth: "infinity" },
    Link("https://edition.cnn.com/markets/fear-and-greed", HStack({ spacing: 6, height: 32, maxWidth: "infinity", frameAlign: "leading" },
      t("Fear & Greed", 13, "regular", { color: gray, fixedSize: true }),
      f ? t(f.score, 13, "bold", { contentTransition: "numericText", monospacedDigit: true, accentable: true, fixedSize: true }) : t("\u2013", 13, "bold"),
      f ? t(moodWord(f.rating), 13, "semibold", { color: moodColor(f.rating), fixedSize: true }) : null,
      Spacer({ minLength: 4 }),
      f ? HStack({ spacing: 3 }, t(signed(f.d1), 13, "semibold", { color: tone(f.d1) }), t("1d \u00B7", 13, "regular", { color: gray }), t(signed(f.d7), 13, "semibold", { color: tone(f.d7) }), t("1w", 13, "regular", { color: gray })) : null)),
    refresh());
};
const history = (ctx, h) => { const d = ctx.state.fg?.hist || [];
  return VStack({ align: "leading", spacing: 4, height: h, maxWidth: "infinity" }, t("Fear & Greed, last 30 days", 13, "regular", { color: gray }),
    d.length > 1 ? Chart({ type: "line", data: d, domain: [0, 100], color: ink, lineWidth: 2.5, goal: 50, mark: { at: -1, dot: 8 }, xAxis: false, yAxis: false, maxWidth: "infinity", maxHeight: "infinity", label: "Fear and Greed over the last 30 days" })
      : t("History comes with the next update", 13, "regular", { color: muted, maxHeight: "infinity" })); };
const empty = ctx => VStack({ ...root, spacing: 8, align: "center" }, Icon("chart-line", { font: 28, color: gray }), t(ctx.loadError ? "Not loaded" : "Loading", 15, "semibold"), refresh());

widget = {
  layout: 2,
  initialState: { rows: {}, fg: null },
  refreshMinutes: 15,
  async load(ctx) {
    const us = new Set(MARKETS.flatMap(m => m.from.filter(f => f.kind === "us").map(f => f.s)));
    const syms = [...new Set(MARKETS.flatMap(m => m.from.map(f => f.s)))], got = {};
    let failed = 0, last = null;
    await Promise.all(syms.map(async s => { try { got[s] = await chart(s, us.has(s), ctx.now); } catch (e) { failed++; last = e; } }));
    try { ctx.state.fg = await fearGreed(ctx.now); } catch (e) { last = e; if (!ctx.state.fg) failed++; }
    const fx = got["EURUSD=X"];
    for (const m of MARKETS) {
      let cands = m.from.map(f => ({ ...f, d: got[f.s] })).filter(f => f.d && (f.kind !== "us" || fx));
      // Outside the US session an index gives way to its futures, whatever the time stamps say.
      if (cands.some(f => f.kind === "fut")) cands = cands.filter(f => f.kind !== "idx" || f.d.open);
      const best = cands.sort((a, b) => b.d.time - a.d.time)[0];
      if (best) ctx.state.rows[m.key] = { ...stats(best.d, best.kind === "us" ? fx : null), kind: best.d.post ? "post" : best.kind };
    }
    if (failed > syms.length / 2 || !Object.keys(ctx.state.rows).length) throw last || new Error("No market data");
  },
  actions: { async refresh(ctx) { await widget.load(ctx); } },
  leftOut: { small: ["refresh"] },
  render(ctx) {
    const f = ctx.family;
    if (!Object.keys(ctx.state.rows).length) return empty(ctx);
    const col = { ...root, align: "leading", spacing: 0 };
    if (f === "small") return VStack(col, table(ctx, MARKETS.slice(0, 2).map(m => ({ ...m, name: m.key === "ndx" ? "Nasdaq" : m.name })), { gap: 6, h: 26, d1: 52, tags: false }), Spacer({ minLength: 0 }),
      VStack({ align: "leading", spacing: 6 }, t("Fear & Greed", 13, "regular", { color: gray }),
        ctx.state.fg ? t(ctx.state.fg.score + " " + moodWord(ctx.state.fg.rating), 13, "semibold", { color: moodColor(ctx.state.fg.rating) }) : t("\u2013", 13, "semibold")));
    // Medium: 4 rows and the Fear & Greed line fill the 122 pt, so the column heads stay in large.
    if (f === "medium") return VStack(col, table(ctx, MARKETS.filter(m => ["spx", "ndx", "em", "fx"].includes(m.key)), { gap: 6, h: 22, price: 66, d1: 50, hi: 52 }), Spacer({ minLength: 0 }), moodLine(ctx, 17));
    const big = { gap: 4, head: 24, h: 28, price: 59, d1: 46, hi: 41, bar: 29, breaks: ["em", "meta"] };
    if (f === "extraWide") return HStack({ ...root, spacing: 32, align: "top" },
      VStack({ spacing: 0, maxWidth: "infinity", maxHeight: "infinity" }, table(ctx, MARKETS, { ...big, h: 31 }), Spacer({ minLength: 0 })),
      VStack({ spacing: 12, maxWidth: "infinity", maxHeight: "infinity" }, moodLine(ctx, 20), history(ctx, 268)));
    if (f === "extraLarge") return VStack(col, table(ctx, MARKETS, { ...big, h: 34 }), Spacer({ minLength: 8 }), moodLine(ctx, 20), Spacer({ minLength: 8 }), history(ctx, 120));
    return VStack(col, table(ctx, MARKETS, big), Spacer({ minLength: 0 }), moodLine(ctx, 20));
  },
  extraWide: ctx => widget.render(ctx),
};
