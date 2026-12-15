"use strict";
/* Ordinal Admin: welfare overview of recruits who opted in to share check-in scores.
   Journal, Ask and Vent text never leave the recruit's device; only check-in numbers appear here.
   Live mode reads the check-ins recruits share from Supabase; demo mode generates seeded sample data (same on every load). */

const D = 550, WIN = 7, TODAY = D - 1, DAY = 864e5;
let ENROLLED = 2960; // D: days since the programme launched
const RANGES = [[7, "7 days"], [30, "30 days"], [91, "3 months"], [182, "6 months"], [365, "1 year"], [D, "All time"]];
let COMPANIES = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Support"], PLT = 4; // sample units; live data switches to the real ones in loadReal
const PER = 100, N = COMPANIES.length * PLT * PER;
let plName = (c, k) => COMPANIES[c] + " " + (k + 1), coName = c => COMPANIES[c] + " Company";
const LIVE_PLT = [["1", "Platoon 1"], ["2", "Platoon 2"], ["3", "Platoon 3"], ["4", "Platoon 4"], ["5", "Platoon 5"], ["Taskforce", "Taskforce"]]; // same as ORD_PLATOONS in auth.js
const FACTORS = ["Sleep", "Duty roster", "Fitness / IPPT", "Family", "Commander", "Peers", "Health / injury", "Finances"];
const BANDS = [
  { label: "Stable", min: 0, color: "#3c7d5f" },
  { label: "Watch", min: 35, color: "#d9a21b" },
  { label: "High", min: 50, color: "#e07a4f" },
  { label: "Severe", min: 65, color: "#c8362f" }
];
const PARTS = [["Low mood", 30], ["High stress", 25], ["Sleep loss", 15], ["Low energy", 10], ["Worsening mood", 10], ["Fewer check-ins", 10]];
const isCamp = d => (((TODAY - 11 - d) % 70) + 70) % 70 <= 4; // 5-day field camp every 10 weeks, the latest ending 11 days ago
const STATUS = { open: "Open", ack: "Acknowledged", assigned: "Assigned", resolved: "Resolved" };
const ASSIGNEES = ["Platoon commander", "Medical officer", "Unit counsellor", "Company sergeant major"];
const HEAT = { light: ["#f3e4cf", "#ecc6a4", "#e3a27c", "#d47a58", "#b8523a", "#8c2f22"], dark: ["#2a3b31", "#4f4130", "#7a4a33", "#a9563c", "#d16b48", "#f08e66"] };

const bandOf = s => s >= BANDS[3].min ? 3 : s >= BANDS[2].min ? 2 : s >= BANDS[1].min ? 1 : 0;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const R = v => Math.round(v * 10) / 10;
const t0 = new Date(); t0.setHours(0, 0, 0, 0);
const dateOf = d => new Date(t0.getTime() - (TODAY - d) * DAY);
const fmtD = d => dateOf(d).toLocaleDateString("en-SG", { day: "numeric", month: "short" });
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const fx = (v, n = 1) => Number.isFinite(v) ? v.toFixed(n) : "-";
const pc = (a, b) => b ? 100 * a / b : 0;
const fmtP = p => p < .001 ? "<0.001" : p.toFixed(3);
const sign = v => (v > 0 ? "+" : "") + v;

/* ---------- statistics ---------- */
const nz = v => Math.abs(v) < 1e-30 ? 1e-30 : v;
const S = {
  sum: a => a.reduce((x, y) => x + y, 0),
  mean: a => a.length ? S.sum(a) / a.length : NaN,
  sd(a) { if (a.length < 2) return 0; const m = S.mean(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); },
  ci: a => 1.96 * S.sd(a) / Math.sqrt(a.length),
  q(sorted, p) { const i = (sorted.length - 1) * p, lo = Math.floor(i); return sorted[lo] + (sorted[Math.min(lo + 1, sorted.length - 1)] - sorted[lo]) * (i - lo); },
  skew(a) { const m = S.mean(a), s = S.sd(a), n = a.length; return s && n > 2 ? n / ((n - 1) * (n - 2)) * a.reduce((x, y) => x + ((y - m) / s) ** 3, 0) : 0; },
  r(x, y) { const mx = S.mean(x), my = S.mean(y); let a = 0, b = 0, c = 0; for (let i = 0; i < x.length; i++) { a += (x[i] - mx) * (y[i] - my); b += (x[i] - mx) ** 2; c += (y[i] - my) ** 2; } return b && c ? a / Math.sqrt(b * c) : 0; },
  lgamma(z) {
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < .5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - S.lgamma(1 - z);
    z -= 1; let x = c[0]; for (let i = 1; i < 9; i++) x += c[i] / (z + i);
    const t = z + 7.5; return .5 * Math.log(2 * Math.PI) + (z + .5) * Math.log(t) - t + Math.log(x);
  },
  cf(x, a, b) { // Lentz continued fraction for the incomplete beta
    let c = 1, d = 1 / nz(1 - (a + b) * x / (a + 1)), h = d;
    for (let m = 1; m <= 300; m++) {
      const m2 = 2 * m; let aa = m * (b - m) * x / ((a + m2 - 1) * (a + m2));
      d = 1 / nz(1 + aa * d); c = nz(1 + aa / c); h *= d * c;
      aa = -(a + m) * (a + b + m) * x / ((a + m2) * (a + m2 + 1));
      d = 1 / nz(1 + aa * d); c = nz(1 + aa / c); const del = d * c; h *= del;
      if (Math.abs(del - 1) < 3e-12) break;
    }
    return h;
  },
  ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(S.lgamma(a + b) - S.lgamma(a) - S.lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * S.cf(x, a, b) / a : 1 - bt * S.cf(1 - x, b, a) / b;
  },
  tP: (t, df) => Number.isFinite(t) ? S.ibeta(df / (df + t * t), df / 2, .5) : 0, // two-tailed
  fP: (f, d1, d2) => S.ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2),
  welch(a, b) { const va = S.sd(a) ** 2 / a.length, vb = S.sd(b) ** 2 / b.length, t = (S.mean(a) - S.mean(b)) / Math.sqrt(va + vb), df = (va + vb) ** 2 / (va * va / (a.length - 1) + vb * vb / (b.length - 1)); return { t, df, p: S.tP(t, df) }; },
  paired(a, b) { const d = a.map((v, i) => v - b[i]), n = d.length, t = S.mean(d) / (S.sd(d) / Math.sqrt(n)); return { t, df: n - 1, p: S.tP(t, n - 1), diff: S.mean(d) }; },
  anova(gs) {
    const all = gs.flat(), gm = S.mean(all), d1 = gs.length - 1, d2 = all.length - gs.length; let ssb = 0, ssw = 0;
    gs.forEach(g => { const m = S.mean(g); ssb += g.length * (m - gm) ** 2; g.forEach(v => { ssw += (v - m) ** 2; }); });
    const F = (ssb / d1) / (ssw / d2); return { F, d1, d2, p: S.fP(F, d1, d2), eta: ssb / (ssb + ssw) };
  },
  cohen(a, b) { const sp = Math.sqrt(((a.length - 1) * S.sd(a) ** 2 + (b.length - 1) * S.sd(b) ** 2) / (a.length + b.length - 2)); return sp ? (S.mean(a) - S.mean(b)) / sp : 0; }
};

/* ---------- sample data ---------- */
const people = [], byId = {};
const mood = new Uint8Array(N * D), stress = new Uint8Array(N * D), energy = new Uint8Array(N * D), sleep2 = new Uint8Array(N * D), factor = new Int8Array(N * D).fill(-1), H = new Float32Array(N * D);

function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function generate() {
  const r = rng(20261116), g = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const pe = Array.from({ length: COMPANIES.length * PLT }, () => g() * .18);
  const strain = d => .55 * clamp((d - (TODAY - 120)) / 30, 0, 1); // Charlie 3 starts running hot four months ago, so ranges show a real change
  for (let k = 5 * PLT; k < 6 * PLT; k++) pe[k] -= .2; // support roles carry less training load
  const perm = Array.from({ length: N }, (_, i) => i);
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < N; i++) {
    const co = Math.floor(i / (PLT * PER)), pl = Math.floor(i / PER) % PLT, res = g(), engage = .62 + .33 * r(), sb = 6.3 + .55 * g(), prim = Math.floor(r() * FACTORS.length);
    const eps = []; for (let s = -r() * 200; s < D; s += 80 + r() * 300) if (r() < .75) eps.push({ on: Math.floor(s), len: 5 + Math.floor(r() * 24), mag: .7 + r() * 1.5 });
    const p = { i, id: "R-" + (10001 + perm[i] * 4 + i % 3), co, pl, unit: COMPANIES[co] + " " + (pl + 1) };
    people.push(p); byId[p.id] = p;
    for (let d = 0; d < D; d++) {
      const wd = dateOf(d).getDay(), wknd = wd === 0 || wd === 6;
      const glob = (d < 7 ? .35 * (7 - d) / 7 : 0) + (isCamp(d) ? .75 : 0) - (wknd ? .25 : 0);
      const ep = eps.find(x => d >= x.on && d < x.on + x.len), e = ep ? ep.mag * Math.min(1, (d - ep.on + 1) / 3) : 0;
      const z = -.45 * res + pe[co * PLT + pl] + (co === 2 && pl === 2 ? strain(d) : 0) + glob + e + .55 * g();
      if (r() > engage - .15 * Math.max(z, 0) - (e > 1.3 ? .25 : 0)) continue; // distressed recruits check in less
      const k = i * D + d, guard = r() < .08, sl = clamp(sb - .7 * Math.max(z, 0) - (guard ? 2 : 0) + .6 * g(), 3, 9.5);
      mood[k] = clamp(Math.round(3.5 - .85 * z + .45 * g()), 1, 5);
      stress[k] = clamp(Math.round(2.3 + .85 * z + .45 * g()), 1, 5);
      energy[k] = clamp(Math.round(3.4 - .45 * z - Math.max(0, 6.5 - sl) * .35 + .5 * g()), 1, 5);
      sleep2[k] = Math.round(sl * 2);
      if (mood[k] <= 2) factor[k] = guard && r() < .6 ? 1 : sl < 5 && r() < .4 ? 0 : r() < .5 ? prim : Math.floor(r() * FACTORS.length);
    }
  }
  for (let i = 0; i < N; i++) for (let d = 0; d < D; d++) H[i * D + d] = scoreAt(i, d).score;
}

/* ---------- live data ---------- */
const APP_FACTOR = { "Sleep": 0, "Duty or training": 1, "Fitness": 2, "Family and home": 3, "Commanders": 4 }; // app check-in answers to FACTORS
function loadReal(profiles, rows) {
  COMPANIES = ["AOF 1st Coy"]; PLT = LIVE_PLT.length; plName = (c, k) => LIVE_PLT[k][1]; coName = c => COMPANIES[c];
  people.length = 0; Object.keys(byId).forEach(k => delete byId[k]);
  [mood, stress, energy, sleep2, H].forEach(a => a.fill(0)); factor.fill(-1);
  const idx = {};
  profiles.forEach(pr => {
    const co = COMPANIES.indexOf(pr.company), pl = LIVE_PLT.findIndex(x => x[0] === pr.platoon); if (co < 0 || pl < 0 || people.length >= N) return; // shortcut: capped at N (2,400) recruits, raise N past that
    const p = { i: people.length, id: "R-" + pr.id.slice(0, 8).toUpperCase(), co, pl, unit: LIVE_PLT[pl][1], name: pr.name, section: pr.section || "", lastDay: -1 }; // name and section are typed by recruits: always esc()
    people.push(p); byId[p.id] = p; idx[pr.id] = p.i;
  });
  rows.forEach(c => {
    const i = idx[c.user_id], d = TODAY - Math.round((t0 - new Date(c.day + "T00:00:00")) / DAY);
    if (i != null && d >= 0 && d <= TODAY) people[i].lastDay = Math.max(people[i].lastDay, d); // any answer counts as checked in
    if (i == null || !c.mood || d < 0 || d > TODAY) return; // the score is built on mood, so days without it are skipped
    const k = i * D + d;
    mood[k] = c.mood; stress[k] = c.stress || 3; energy[k] = c.energy || 3; // skipped questions count as middling
    sleep2[k] = 14; // the app does not ask about sleep: 7 h adds nothing to the score
    if (c.mood <= 2 && c.factor in APP_FACTOR) factor[k] = APP_FACTOR[c.factor];
  });
  people.forEach(p => { for (let d = 0; d < D; d++) H[p.i * D + d] = scoreAt(p.i, d).score; });
}

/* ---------- hardship score ---------- */
function win(i, end) {
  let n = 0, m = 0, s = 0, e = 0, sl = 0, worst = 0; const from = Math.max(0, end - WIN + 1);
  for (let d = from; d <= end; d++) { const k = i * D + d; if (!mood[k]) continue; n++; m += mood[k]; s += stress[k]; e += energy[k]; sl += sleep2[k] / 2; if (stress[k] === 5) worst++; }
  const days = Math.max(0, end - from + 1);
  return n ? { n, m: m / n, s: s / n, e: e / n, sl: sl / n, worst, days } : { n: 0, days };
}
function scoreAt(i, end) {
  const cur = win(i, end), prev = end >= WIN ? win(i, end - WIN) : { n: 0, days: 0 }, b = cur.n ? cur : prev.n ? prev : null;
  if (!b) return { score: 0, parts: PARTS.map(() => 0), cur, prev };
  const rate = cur.n / cur.days, prate = prev.days ? prev.n / prev.days : rate;
  const parts = [(5 - b.m) / 4 * 30, (b.s - 1) / 4 * 25, clamp((7 - b.sl) / 3, 0, 1) * 15, (5 - b.e) / 4 * 10,
    cur.n && prev.n ? clamp((prev.m - cur.m) / 1.5, 0, 1) * 10 : 0, prev.n ? clamp((prate - rate) / .6, 0, 1) * 10 : 0];
  return { score: Math.round(S.sum(parts)), parts, cur, prev };
}
function reasons(sc) {
  const b = sc.cur.n ? sc.cur : sc.prev, out = [];
  if (!b.n) return out;
  if (!sc.cur.n) out.push("No check-ins in 7 days");
  if (sc.parts[0] >= 15) out.push("Mood " + fx(b.m) + "/5");
  if (sc.parts[1] >= 12) out.push("Stress " + fx(b.s) + "/5" + (b.worst ? ", overwhelmed " + b.worst + "d" : ""));
  if (sc.parts[2] >= 7) out.push("Sleep " + fx(b.sl) + "h");
  if (sc.parts[3] >= 6) out.push("Energy " + fx(b.e) + "/5");
  if (sc.parts[4] >= 5) out.push("Mood down " + fx(sc.prev.m - sc.cur.m) + " on last week");
  if (sc.parts[5] >= 5) out.push("Check-ins " + sc.prev.n + " to " + sc.cur.n);
  return out;
}

if (typeof module !== "undefined") module.exports = { S, generate, loadReal, scoreAt, bandOf, H, mood, factor, people, N, D, TODAY, BANDS };
if (typeof document !== "undefined") boot();

/* ---------- UI ---------- */
function boot() {
  const store = {
    get(k, d) { try { const v = localStorage.getItem("ord." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ord." + k, JSON.stringify(v)); } catch { /* storage blocked: changes last for this session only */ } }
  };
  const $ = id => document.getElementById(id), view = $("view");
  const st = { tab: "overview", co: -1, range: 30, bands: new Set([2, 3]), status: "active", sort: "score", q: "", show: 60, open: null, live: true, pending: 0 };
  const cases = store.get("admin.cases", {}), notes = [];
  let liveTimer = null, lastFocus = null;

  const scope = () => st.co < 0 ? people : people.filter(p => p.co === st.co);
  const now = p => H[p.i * D + TODAY];
  const caseOf = p => cases[p.id] || { status: "open" };
  const pill = b => `<span class="pill b${b}"><i></i>${BANDS[b].label}</span>`;
  const theme = () => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const heat = v => !Number.isFinite(v) ? "transparent" /* nobody in that unit or period */ : HEAT[theme()][clamp(Math.floor((v - 20) / 5), 0, 5)];
  const lastSeen = p => { for (let d = TODAY; d >= 0; d--) if (mood[p.i * D + d]) return d; return -1; };
  const lastDay = p => p.lastDay ?? lastSeen(p), missing = () => scope().filter(p => lastDay(p) !== TODAY);
  const unitOf = p => p.unit + (p.section ? " · " + esc(p.section) : "");
  const ago = d => d < 0 ? "Never" : d === TODAY ? "Today" : d === TODAY - 1 ? "Yesterday" : (TODAY - d) + " days ago";
  const groupsFor = () => st.co < 0
    ? COMPANIES.map((name, c) => ({ name, ps: people.filter(p => p.co === c) }))
    : Array.from({ length: PLT }, (_, k) => ({ name: plName(st.co, k), ps: people.filter(p => p.co === st.co && p.pl === k) }));
  const platoons = () => (st.co < 0 ? COMPANIES.map((_, c) => c) : [st.co]).flatMap(c => Array.from({ length: PLT }, (_, k) => ({ name: plName(c, k), ps: people.filter(p => p.co === c && p.pl === k) })));

  /* period: scores need a full 7-day window, so the earliest usable day is WIN */
  const rangeName = () => RANGES.find(x => x[0] === st.range)[1];
  const pFrom = () => Math.max(WIN, TODAY - st.range + 1);
  const prevFrom = () => { const len = TODAY - pFrom() + 1, f = pFrom() - len; return f >= WIN ? f : -1; };
  const periodText = () => `${fmtD(pFrom())}${st.range > 182 ? " " + dateOf(pFrom()).getFullYear() : ""} to ${fmtD(TODAY)}`;
  function buckets(from, to, unit) {
    const out = [];
    if (unit === "month") {
      for (let d = from; d <= to;) { const m = dateOf(d).getMonth(); let e = d; while (e < to && dateOf(e + 1).getMonth() === m) e++; out.push({ from: d, to: e, label: dateOf(d).toLocaleDateString("en-SG", { month: "short", year: "2-digit" }) }); d = e + 1; }
      return out;
    }
    const step = unit === "week" ? 7 : 1;
    for (let e = to; e >= from; e -= step) out.unshift({ from: Math.max(from, e - step + 1), to: e, label: st.range > 182 ? dateOf(e).toLocaleDateString("en-SG", { month: "short", year: "2-digit" }) : fmtD(e) });
    return out;
  }
  const span = b => b.from === b.to ? fmtD(b.from) : `${fmtD(b.from)} to ${fmtD(b.to)}`;
  function series(ps, bs) { // per bucket: mean of each recruit's bucket mean, its CI, and average daily High/Severe counts
    return bs.map(b => {
      const len = b.to - b.from + 1, pm = new Array(ps.length); let hi = 0, sev = 0, ci = 0;
      ps.forEach((p, k) => { let s = 0; for (let d = b.from; d <= b.to; d++) { const v = H[p.i * D + d], bd = bandOf(v); s += v; if (bd === 2) hi++; else if (bd === 3) sev++; if (mood[p.i * D + d]) ci++; } pm[k] = s / len; });
      const m = S.mean(pm), e = S.ci(pm); return { ...b, len, m, lo: m - e, hi: m + e, high: hi / len, sev: sev / len, rate: pc(ci, ps.length * len), pm };
    });
  }
  function pstats(p, from, to) { // one recruit over a span of days
    let n = 0, m = 0, s = 0, e = 0, sl = 0, h = 0, pk = 0; const len = to - from + 1;
    for (let d = from; d <= to; d++) { const k = p.i * D + d; h += H[k]; pk = Math.max(pk, H[k]); if (mood[k]) { n++; m += mood[k]; s += stress[k]; e += energy[k]; sl += sleep2[k] / 2; } }
    return { n, len, m: m / n, s: s / n, e: e / n, sl: sl / n, h: h / len, pk, rate: n / len };
  }
  const rangeBar = () => `<div class="filters no-print" role="group" aria-label="Time period"><span class="muted small">Period</span>${RANGES.map(([v, t]) => `<button class="chip" data-range="${v}" aria-pressed="${st.range === v}">${t}</button>`).join("")}<span class="muted small">${periodText()}</span></div>`;

  /* theme: the saved choice, else whatever the host page or OS already prefers */
  const setTheme = t => { document.documentElement.dataset.theme = t; $("themeBtn").textContent = t === "dark" ? "Light" : "Dark"; };
  const sysDark = document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  setTheme((store.get("settings", {}).theme || (sysDark ? "dark" : "light")) === "dark" ? "dark" : "light");

  /* ---------- chart pieces ---------- */
  const CW = 720;
  const gridY = (yMax, step, l, r, y, fmt = v => v) => { let s = ""; for (let v = 0; v <= yMax + 1e-9; v += step) s += `<line class="gl" x1="${l}" x2="${r}" y1="${R(y(v))}" y2="${R(y(v))}"/><text x="${l - 6}" y="${R(y(v)) + 4}" text-anchor="end">${fmt(v)}</text>`; return s; };
  const xTicks = (bs, x, y) => { const every = Math.max(1, Math.ceil(bs.length / 6)); return bs.map((b, j) => (bs.length - 1 - j) % every === 0 ? `<text x="${R(x(j))}" y="${y}" text-anchor="middle">${b.label}</text>` : "").join(""); };
  const hasCamp = b => { if (sb) return false; /* camp dates are part of the sample data */ for (let d = b.from; d <= b.to; d++) if (isCamp(d)) return true; return false; };
  function camp(bs, x, bw, top, bot) { // shade each run of buckets that overlaps a field camp; label only the latest
    const runs = []; bs.forEach((b, j) => { if (!hasCamp(b)) return; const r = runs[runs.length - 1]; if (r && r[1] === j - 1) r[1] = j; else runs.push([j, j]); });
    return runs.map(([a, b], k) => { const x0 = x(a) - bw / 2, w = (b - a + 1) * bw; return `<rect class="camp" x="${R(x0)}" y="${top}" width="${R(w)}" height="${bot - top}"/>` + (k === runs.length - 1 ? `<text x="${R(Math.min(x0 + w / 2, CW - 40))}" y="${top + 11}" text-anchor="middle">Field camp</text>` : ""); }).join("");
  }
  const path = (vals, x, y) => vals.map((v, j) => (j ? "L" : "M") + R(x(j)) + " " + R(y(v))).join("");

  function lineChart(o) {
    const Hh = 210, l = 34, r = 8, t = 8, b = 24, n = o.ds.length, bw = (CW - l - r) / n, x = j => l + (j + .5) * bw, y = v => t + (Hh - t - b) * (1 - (v - o.yMin) / (o.yMax - o.yMin));
    let s = `<svg viewBox="0 0 ${CW} ${Hh}" role="img" aria-label="${o.label}">` + camp(o.ds, x, bw, t, Hh - b);
    for (let v = o.yMin; v <= o.yMax; v += o.step) s += `<line class="gl" x1="${l}" x2="${CW - r}" y1="${R(y(v))}" y2="${R(y(v))}"/><text x="${l - 6}" y="${R(y(v)) + 4}" text-anchor="end">${v}</text>`;
    s += `<path d="${path(o.hi, x, y)}${o.lo.map((v, j) => "L" + R(x(n - 1 - j)) + " " + R(y(o.lo[n - 1 - j]))).join("")}Z" fill="${o.color}" opacity=".16"/>`;
    s += `<path d="${path(o.v, x, y)}" fill="none" stroke="${o.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    s += xTicks(o.ds, x, Hh - 6) + o.ds.map((d, j) => `<rect class="hit" x="${R(l + j * bw)}" y="${t}" width="${R(bw)}" height="${Hh - t - b}" data-tip="${esc(o.tip(j))}"/>`).join("");
    return s + "</svg>";
  }
  function stackChart(o) {
    const Hh = 210, l = 34, r = 8, t = 8, b = 24, n = o.ds.length, bw = (CW - l - r) / n, x = j => l + (j + .5) * bw, ph = Hh - t - b, y = v => t + ph * (1 - v / o.yMax);
    let s = `<svg viewBox="0 0 ${CW} ${Hh}" role="img" aria-label="${o.label}">` + camp(o.ds, x, bw, t, Hh - b) + gridY(o.yMax, o.step, l, CW - r, y);
    o.ds.forEach((d, j) => { let base = 0; o.series.forEach(se => { const v = se.v[j]; if (v) s += `<rect class="seg" x="${R(l + j * bw + 2)}" y="${R(y(base + v))}" width="${R(bw - 4)}" height="${R(ph * v / o.yMax)}" rx="2" fill="${se.color}"/>`; base += v; }); });
    s += xTicks(o.ds, x, Hh - 6) + o.ds.map((d, j) => `<rect class="hit" x="${R(l + j * bw)}" y="${t}" width="${R(bw)}" height="${ph}" data-tip="${esc(o.tip(j))}"/>`).join("");
    return s + "</svg>";
  }
  function heatmap(rows, bs) {
    const l = 82, r = 8, t = 4, ch = 18, b = 22, cw = (CW - l - r) / bs.length, gap = cw > 6 ? 1 : .5, Hh = t + rows.length * ch + b;
    let s = `<svg viewBox="0 0 ${CW} ${Hh}" role="img" aria-label="Mean hardship score by platoon over time">`;
    rows.forEach((g, gi) => {
      s += `<text x="${l - 8}" y="${t + gi * ch + ch / 2 + 4}" text-anchor="end">${g.name}</text>`;
      bs.forEach((bk, j) => {
        let sum = 0, hi = 0; const len = bk.to - bk.from + 1;
        g.ps.forEach(p => { for (let d = bk.from; d <= bk.to; d++) { const v = H[p.i * D + d]; sum += v; if (v >= BANDS[2].min) hi++; } });
        const m = sum / (g.ps.length * len);
        s += `<rect class="cell" x="${R(l + j * cw + gap)}" y="${t + gi * ch + 1}" width="${R(cw - 2 * gap)}" height="${ch - 2}" rx="${cw > 6 ? 2 : 1}" fill="${heat(m)}" data-tip="${esc(`<b>${g.name}, ${span(bk)}</b><br>Mean score ${fx(m)}<br>${len > 1 ? fx(hi / len) + " a day" : hi} at High or Severe, of ${g.ps.length}`)}"/>`;
      });
    });
    return s + xTicks(bs, j => l + (j + .5) * cw, Hh - 6) + "</svg>";
  }
  function histogram(vals) {
    const Hh = 220, l = 40, r = 8, t = 16, b = 26, bins = Array(20).fill(0); vals.forEach(v => bins[Math.min(19, Math.floor(v / 5))]++);
    const yMax = Math.ceil(Math.max(...bins) / 100) * 100 || 10, bw = (CW - l - r) / 20, ph = Hh - t - b, y = v => t + ph * (1 - v / yMax);
    let s = `<svg viewBox="0 0 ${CW} ${Hh}" role="img" aria-label="Distribution of hardship scores">` + gridY(yMax, yMax / 4, l, CW - r, y);
    bins.forEach((c, j) => { if (c) s += `<rect x="${R(l + j * bw + 1)}" y="${R(y(c))}" width="${R(bw - 2)}" height="${R(ph * c / yMax)}" rx="3" fill="${BANDS[bandOf(j * 5)].color}"/>`; });
    BANDS.slice(1).forEach(bd => { const xx = R(l + bd.min / 5 * bw); s += `<line class="thr" x1="${xx}" x2="${xx}" y1="${t - 6}" y2="${Hh - b}"/><text x="${xx + 4}" y="${t}" >${bd.label} ${bd.min}+</text>`; });
    for (let v = 0; v <= 100; v += 10) s += `<text x="${R(l + v / 5 * bw)}" y="${Hh - 8}" text-anchor="middle">${v}</text>`;
    s += bins.map((c, j) => `<rect class="hit" x="${R(l + j * bw)}" y="${t}" width="${R(bw)}" height="${ph}" data-tip="${esc(`<b>Score ${j * 5} to ${j * 5 + 4}</b><br>${c} recruits (${fx(pc(c, vals.length))}%)`)}"/>`).join("");
    return s + "</svg>";
  }
  function personChart(p) {
    const from = pFrom(), n = TODAY - from + 1, squares = n <= 91, W = 520, Hh = 170, l = 30, r = 6, t = 6, b = squares ? 34 : 20, bw = (W - l - r) / n, x = j => l + (j + .5) * bw, ph = Hh - t - b, y = v => t + ph * (1 - v / 100);
    let s = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Hardship score, ${rangeName()}">`;
    BANDS.forEach((bd, k) => { const top = k < 3 ? BANDS[k + 1].min : 100; s += `<rect x="${l}" y="${R(y(top))}" width="${W - l - r}" height="${R(y(bd.min) - y(top))}" fill="${bd.color}" opacity=".1"/>`; });
    s += [0, 35, 50, 65, 100].map(v => `<text x="${l - 5}" y="${R(y(v)) + 4}" text-anchor="end">${v}</text>`).join("");
    const vals = Array.from({ length: n }, (_, j) => H[p.i * D + from + j]);
    s += `<path d="${path(vals, x, y)}" fill="none" stroke="var(--ink)" stroke-width="${n > 120 ? 1.5 : 2}" stroke-linejoin="round"/>`;
    if (squares) for (let j = 0; j < n; j++) { const sz = Math.min(6, bw - 1.5); s += `<rect x="${R(x(j) - sz / 2)}" y="${Hh - b + 6}" width="${R(sz)}" height="${R(sz)}" rx="1.5" fill="${mood[p.i * D + from + j] ? "var(--ink-soft)" : "none"}" stroke="var(--ink-soft)"/>`; }
    s += `<text x="${l}" y="${Hh - 4}">${fmtD(from)}</text><text x="${W - r}" y="${Hh - 4}" text-anchor="end">Today</text>${squares ? `<text x="${W / 2}" y="${Hh - 4}" text-anchor="middle">Filled square = checked in</text>` : ""}`;
    s += vals.map((v, j) => { const d = from + j, k = p.i * D + d; return `<rect class="hit" x="${R(l + j * bw)}" y="${t}" width="${R(bw)}" height="${ph}" data-tip="${esc(`<b>${fmtD(d)}</b><br>Score ${v} (${BANDS[bandOf(v)].label})${mood[k] ? "<br>Mood " + mood[k] + ", stress " + stress[k] : "<br>No check-in"}`)}"/>`; }).join("");
    return s + "</svg>";
  }
  const legend = items => `<div class="legend">${items.map(([c, t]) => `<span><span class="sw" style="background:${c}"></span>${t}</span>`).join("")}</div>`;

  const chartUnit = () => st.range <= 91 ? "day" : "week";
  const delta = (v, n = 1, unit = "") => `<span class="delta ${v > 0 ? "up" : "down"}">${v > 0 ? "+" : ""}${fx(v, n)}${unit}</span>`;

  /* ---------- Overview ---------- */
  function renderOverview() {
    const ps = scope(), sc = ps.map(now), bands = [0, 0, 0, 0], from = pFrom(), pf = prevFrom(), len = TODAY - from + 1;
    sc.forEach(s => bands[bandOf(s)]++);
    const enrolled = st.co < 0 ? ENROLLED : Math.round(ENROLLED / COMPANIES.length);
    const cur = ps.map(p => pstats(p, from, TODAY)), prv = pf >= 0 ? ps.map(p => pstats(p, pf, from - 1)) : null;
    const ciN = S.sum(cur.map(x => x.n)), rate = pc(ciN, ps.length * len), meanH = S.mean(cur.map(x => x.h));
    const vsPrev = (a, b, n, unit) => prv ? `${delta(a - b, n, unit)} vs previous ${rangeName()}` : "No earlier period to compare";
    const flagged = bands[2] + bands[3];
    let fresh = 0; ps.forEach(p => { for (let d = from; d <= TODAY; d++) if (bandOf(H[p.i * D + d]) >= 2 && bandOf(H[p.i * D + d - 1]) < 2) fresh++; });
    const dly = series(ps, buckets(from, TODAY, chartUnit())), top = ps.slice().sort((a, b) => now(b) - now(a)).slice(0, 8);
    const peak = dly.reduce((a, b) => b.high + b.sev > a.high + a.sev ? b : a);
    const top4 = Math.max(1, (peak.high + peak.sev) / 4), mag = 10 ** Math.floor(Math.log10(top4)), yStep = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= top4), yMaxStack = yStep * Math.ceil((peak.high + peak.sev) / yStep);
    const yMin = Math.max(0, Math.floor(Math.min(...dly.map(b => b.lo)) / 5) * 5), yMax = Math.ceil(Math.max(...dly.map(b => b.hi)) / 5) * 5 || 5;
    const perDay = chartUnit() === "day" ? "" : " a day";
    const kpi = (lab, v, small) => `<div class="card kpi"><span class="lab">${lab}</span><span class="v">${v}</span><small>${small}</small></div>`;
    view.innerHTML = `
      <p class="privacy">Showing check-in scores from recruits who opted in to welfare sharing. Journal, Ask and Vent entries are never shared. ${sb ? "Live data." : "Sample data."}</p>
      ${rangeBar()}
      <div class="kpis">
        ${kpi("Recruits sharing check-ins", ps.length.toLocaleString(), `of ${enrolled.toLocaleString()} enrolled, ${fx(pc(ps.length, enrolled), 0)}% opted in`)}
        ${kpi("Check-in rate, " + rangeName().toLowerCase(), fx(rate, 0) + "%", `${ciN.toLocaleString()} check-ins · ${prv ? vsPrev(rate, pc(S.sum(prv.map(x => x.n)), ps.length * len), 0, " pts") : "since launch"}`)}
        ${kpi("Mean hardship score, " + rangeName().toLowerCase(), fx(meanH), vsPrev(meanH, prv ? S.mean(prv.map(x => x.h)) : 0, 1, ""))}
        ${kpi("Flagged High or Severe now", flagged, `${bands[3]} Severe · peak ${fx(peak.high + peak.sev, 0)}${perDay}, ${span(peak)}`)}
        ${kpi("New flags, " + rangeName().toLowerCase(), fresh.toLocaleString(), `Moves into High or Severe, ${fx(fresh / len, 1)} a day`)}
      </div>
      <section class="card">
        <div class="card-head"><h2>Hardship level today<small>Each recruit's score over their last 7 days of check-ins, 0 to 100</small></h2><button class="btn ghost sm" data-tab="flagged">Open flagged list</button></div>
        <div class="bandbar" role="img" aria-label="${BANDS.map((b, k) => b.label + " " + bands[k]).join(", ")}">${bands.map((c, k) => c ? `<div style="flex:${c};background:${BANDS[k].color}" data-tip="${esc(`<b>${BANDS[k].label}</b><br>${c} recruits (${fx(pc(c, ps.length))}%)`)}"></div>` : "").join("")}</div>
        <div class="bandrow">${bands.map((c, k) => `<div>${pill(k)}<b>${c.toLocaleString()}</b><small>${fx(pc(c, ps.length))}% · score ${BANDS[k].min}${k < 3 ? " to " + (BANDS[k + 1].min - 1) : "+"}</small></div>`).join("")}</div>
      </section>
      <div class="grid2">
        <section class="card"><div class="card-head"><h2>Mean hardship score<small>${chartUnit() === "day" ? "Daily" : "Weekly"}, with 95% confidence band</small></h2></div>
          <div class="chart">${lineChart({ label: "Mean hardship score over time", ds: dly, v: dly.map(b => b.m), lo: dly.map(b => b.lo), hi: dly.map(b => b.hi), yMin, yMax, step: yMax - yMin > 20 ? 10 : 5, color: "var(--clay)", tip: j => `<b>${span(dly[j])}</b><br>Mean ${fx(dly[j].m)} (95% CI ${fx(dly[j].lo)} to ${fx(dly[j].hi)})` })}</div></section>
        <section class="card"><div class="card-head"><h2>Recruits flagged${chartUnit() === "day" ? " per day" : ", daily average by week"}<small>High and Severe, stacked</small></h2></div>
          <div class="chart">${stackChart({ label: "Recruits at High or Severe over time", ds: dly, yMax: yMaxStack, step: yStep, series: [{ v: dly.map(b => b.high), color: BANDS[2].color }, { v: dly.map(b => b.sev), color: BANDS[3].color }], tip: j => `<b>${span(dly[j])}</b><br>Severe ${fx(dly[j].sev, perDay ? 1 : 0)}${perDay}<br>High ${fx(dly[j].high, perDay ? 1 : 0)}${perDay}` })}</div>
          ${legend([[BANDS[3].color, "Severe"], [BANDS[2].color, "High"]])}</section>
      </div>
      <section class="card"><div class="card-head"><h2>Where hardship is concentrated<small>Mean score by platoon and ${st.range <= 30 ? "day" : "week"}. Darker is higher.</small></h2></div>
        <div class="chart scroll">${heatmap(platoons(), st.range <= 30 ? dly : buckets(from, TODAY, "week"))}</div>
        ${legend(HEAT[theme()].map((c, k) => [c, k === 0 ? "Under 25" : k === 5 ? "45 and over" : `${20 + k * 5} to ${24 + k * 5}`]))}</section>
      <section class="card"><div class="card-head"><h2>Highest scores right now</h2><button class="btn quiet sm" data-tab="flagged">See all</button></div>
        <div class="scroll"><table class="t"><thead><tr><th>Level</th><th class="n">Score</th><th>Recruit</th><th>Unit</th><th>Why flagged</th><th>Status</th></tr></thead>
        <tbody>${top.map(p => { const s = scoreAt(p.i, TODAY), b = bandOf(s.score); return `<tr class="trow r${b}" data-open="${p.id}"><td>${pill(b)}</td><td class="n">${s.score}</td><td class="id"><button data-open="${p.id}">${p.name ? esc(p.name) : p.id}</button></td><td>${p.unit}${p.section ? " · " + esc(p.section) : ""}</td><td class="why">${reasons(s).join(" · ")}</td><td>${STATUS[caseOf(p).status]}</td></tr>`; }).join("")}</tbody></table></div></section>`;
  }

  /* ---------- Flagged ---------- */
  const statusOk = s => st.status === "all" || (st.status === "active" ? s !== "resolved" : s === st.status);
  function flaggedRows() {
    const q = st.q.trim().toLowerCase();
    const from = pFrom();
    const rows = scope().map(p => { const s = now(p); let pk = 0; for (let d = from; d <= TODAY; d++) pk = Math.max(pk, H[p.i * D + d]); return { p, s, b: bandOf(s), d: s - H[p.i * D + from], pk, c: caseOf(p) }; })
      .filter(r => st.bands.has(r.b) && statusOk(r.c.status) && (!q || r.p.id.toLowerCase().includes(q) || (r.p.name || "").toLowerCase().includes(q) || (r.p.section || "").toLowerCase().includes(q) || r.p.unit.toLowerCase().includes(q)));
    const sorts = { score: (a, b) => b.s - a.s, change: (a, b) => b.d - a.d, unit: (a, b) => a.p.unit.localeCompare(b.p.unit) || b.s - a.s, quiet: (a, b) => lastSeen(a.p) - lastSeen(b.p) || b.s - a.s };
    return rows.sort(sorts[st.sort]);
  }
  function renderFlagged() {
    view.innerHTML = `
      <p class="privacy">Scores refresh as check-ins arrive. A flag is a prompt to check in with the recruit, not a diagnosis. Journal, Ask and Vent entries are never shared.</p>
      ${rangeBar()}
      <section class="card">
        <div class="filters no-print" role="group" aria-label="Filters">
          ${[3, 2, 1, 0].map(k => `<button class="chip" data-band="${k}" aria-pressed="${st.bands.has(k)}"><i style="background:${BANDS[k].color}"></i>${BANDS[k].label}</button>`).join("")}
          <label class="sr" for="fStatus">Case status</label><select id="fStatus">${[["active", "Active cases"], ["open", "Open"], ["ack", "Acknowledged"], ["assigned", "Assigned"], ["resolved", "Resolved"], ["all", "All statuses"]].map(([v, t]) => `<option value="${v}"${st.status === v ? " selected" : ""}>${t}</option>`).join("")}</select>
          <label class="sr" for="fSort">Sort</label><select id="fSort">${[["score", "Highest score"], ["change", "Biggest rise"], ["quiet", "Longest silent"], ["unit", "Unit"]].map(([v, t]) => `<option value="${v}"${st.sort === v ? " selected" : ""}>${t}</option>`).join("")}</select>
          <label class="sr" for="fq">Search by ID or unit</label><input id="fq" type="search" placeholder="Search ID or unit" value="${esc(st.q)}">
          <span class="spacer"></span><button class="btn ghost sm" data-export="flagged">Copy CSV</button>
        </div>
        <div id="flagTable"></div>
      </section>`;
    renderFlagTable();
  }
  function renderFlagTable() {
    const rows = flaggedRows(), shown = rows.slice(0, st.show);
    $("flagTable").innerHTML = `<p class="muted small" style="margin:14px 0 6px">${rows.length.toLocaleString()} recruits match</p>
      <div class="scroll"><table class="t"><thead><tr><th>Level</th><th class="n">Score</th><th>Recruit</th><th>Unit</th><th class="n">Mood</th><th class="n">Stress</th><th class="n">Sleep</th><th class="n">Change, ${rangeName().toLowerCase()}</th><th class="n">Peak</th><th>Why flagged</th><th>Last check-in</th><th>Status</th></tr></thead>
      <tbody>${shown.map(({ p, s, b, d, pk, c }) => { const sc = scoreAt(p.i, TODAY), w = sc.cur.n ? sc.cur : sc.prev; return `<tr class="trow r${b}" data-open="${p.id}">
        <td>${pill(b)}</td><td class="n"><span class="scorebar">${s}<span><i style="width:${s}%;background:${BANDS[b].color}"></i></span></span></td>
        <td class="id"><button data-open="${p.id}">${p.name ? esc(p.name) : p.id}</button></td><td>${p.unit}${p.section ? " · " + esc(p.section) : ""}</td>
        <td class="n">${fx(w.m)}</td><td class="n">${fx(w.s)}</td><td class="n">${fx(w.sl)}h</td>
        <td class="n"><span class="delta ${d > 0 ? "up" : "down"}">${sign(d)}</span></td><td class="n">${pk}</td><td class="why">${reasons(sc).join(" · ") || "-"}</td>
        <td>${ago(lastSeen(p))}</td><td>${STATUS[c.status]}${c.to ? `<br><small class="muted">${esc(c.to)}</small>` : ""}</td></tr>`; }).join("") || `<tr><td colspan="12" class="muted">No recruits match these filters.</td></tr>`}</tbody></table></div>
      ${rows.length > st.show ? `<button class="btn quiet sm no-print" data-more style="margin-top:10px">Show ${Math.min(60, rows.length - st.show)} more</button>` : ""}`;
  }

  /* ---------- Report ---------- */
  function renderReport() {
    const ps = scope(), groups = groupsFor(), sc = ps.map(now), from = pFrom(), pf = prevFrom(), len = TODAY - from + 1, rn = rangeName().toLowerCase();
    const cur = ps.map(p => pstats(p, from, TODAY)), prv = pf >= 0 ? ps.map(p => pstats(p, pf, from - 1)) : null, statOf = new Map(ps.map((p, k) => [p, cur[k]]));
    const enrolled = st.co < 0 ? ENROLLED : Math.round(ENROLLED / COMPANIES.length);
    const ciN = S.sum(cur.map(x => x.n)), act7 = ps.filter(p => win(p.i, TODAY).n).length, silent = ps.length - act7;
    const bands = [0, 0, 0, 0]; sc.forEach(v => bands[bandOf(v)]++);
    const startW = ps.map(p => H[p.i * D + from]), hiNow = bands[2] + bands[3], hiStart = startW.filter(v => bandOf(v) >= 2).length;
    const meanH = cur.map(x => x.h), pt = prv ? S.paired(meanH, prv.map(x => x.h)) : null, withCI = cur.filter(x => x.n);
    const pTxt = p => (fmtP(p).startsWith("<") ? "p " : "p = ") + fmtP(p);

    const desc = [["Mood (1 to 5)", withCI.map(x => x.m)], ["Stress (1 to 5)", withCI.map(x => x.s)], ["Energy (1 to 5)", withCI.map(x => x.e)], ["Sleep (hours)", withCI.map(x => x.sl)], ["Check-ins per week", cur.map(x => x.rate * 7)], ["Mean hardship over period", meanH], ["Hardship score today", sc]]
      .map(([name, a]) => { const s = a.slice().sort((x, y) => x - y), m = S.mean(a), e = S.ci(a); return `<tr><td>${name}</td><td class="n">${a.length}</td><td class="n">${fx(m, 2)}</td><td class="n">${fx(S.sd(a), 2)}</td><td class="n">${fx(m - e, 2)} to ${fx(m + e, 2)}</td><td class="n">${fx(S.q(s, .5), 2)}</td><td class="n">${fx(S.q(s, .25), 2)} to ${fx(S.q(s, .75), 2)}</td><td class="n">${fx(s[0], 1)} to ${fx(s[s.length - 1], 1)}</td><td class="n">${fx(S.skew(a), 2)}</td></tr>`; }).join("");

    const unit = st.range <= 7 ? "day" : st.range <= 91 ? "week" : "month", unitName = { day: "Day", week: "Week", month: "Month" }[unit];
    const bs = series(ps, buckets(from, TODAY, unit));
    const trendRows = bs.map((b, j) => { const t = j ? S.paired(b.pm, bs[j - 1].pm) : null; return `<tr><td>${unit === "month" ? b.label : unitName + " " + (j + 1)}${hasCamp(b) ? " (field camp)" : ""}</td><td>${span(b)}</td><td class="n">${fx(b.m)}</td><td class="n">${fx(b.lo)} to ${fx(b.hi)}</td><td class="n">${fx(b.high + b.sev, b.len > 1 ? 1 : 0)}</td><td class="n">${fx(b.rate, 0)}%</td><td class="n">${t ? sign(fx(t.diff, 2)) : "-"}</td><td class="n">${t ? fmtP(t.p) : "-"}</td></tr>`; }).join("");
    const peak = bs.reduce((a, b) => b.m > a.m ? b : a);

    const gst = groups.map(g => {
      const a = g.ps.map(p => statOf.get(p).h), rest = groups.filter(h => h !== g).flatMap(h => h.ps.map(p => statOf.get(p).h)), t = S.welch(a, rest), bb = [0, 0, 0, 0];
      g.ps.forEach(p => { for (let d = from; d <= TODAY; d++) bb[bandOf(H[p.i * D + d])]++; });
      return { g, a, m: S.mean(a), sd: S.sd(a), t, d: S.cohen(a, rest), bb, days: g.ps.length * len };
    });
    const av = S.anova(gst.map(x => x.a)), worstG = gst.reduce((a, b) => b.m > a.m ? b : a);
    const plts = platoons().map(g => ({ g, m: S.mean(g.ps.map(p => statOf.get(p).h)) })), worstP = plts.reduce((a, b) => b.m > a.m ? b : a);

    const cv = [["Mood", x => x.m], ["Stress", x => x.s], ["Energy", x => x.e], ["Sleep", x => x.sl], ["Check-in rate", x => x.rate]], cols = cv.map(([, f]) => withCI.map(f));
    const corrCell = r => { const c = r >= 0 ? "#b8523a" : "#2f6f8f"; return `<td class="c" style="background:color-mix(in srgb, ${c} ${Math.round(Math.abs(r) * 70)}%, transparent)">${fx(r, 2)}</td>`; };
    const corr = cv.map(([n], i) => `<tr><th>${n}</th>${cv.map((_, j) => corrCell(S.r(cols[i], cols[j]))).join("")}</tr>`).join("");
    const sleepMood = S.r(cols[3], cols[0]);

    const fc = FACTORS.map(() => [0, 0]), fTot = [0, 0]; let everN = 0;
    ps.forEach((p, k) => { const g = cur[k].pk >= BANDS[2].min ? 0 : 1; if (!g) everN++; for (let d = from; d <= TODAY; d++) { const f = factor[p.i * D + d]; if (f >= 0) { fc[f][g]++; fTot[g]++; } } });
    const fRows = FACTORS.map((n, i) => ({ n, a: fc[i][0], b: fc[i][1], pa: pc(fc[i][0], fTot[0]), pb: pc(fc[i][1], fTot[1]) })).sort((x, y) => y.pa - x.pa);

    const flg = ps.filter(p => bandOf(now(p)) >= 2), stb = ps.filter(p => bandOf(now(p)) === 0);
    const partAvg = grp => PARTS.map((_, j) => S.mean(grp.map(p => scoreAt(p.i, TODAY).parts[j])));
    const pfl = flg.length ? partAvg(flg) : PARTS.map(() => 0), pstb = stb.length ? partAvg(stb) : PARTS.map(() => 0);
    const topDriver = PARTS.map((x, j) => [x[0], pfl[j] / x[1]]).sort((a, b) => b[1] - a[1]);

    const scopeName = st.co < 0 ? "All companies" : coName(st.co);
    view.innerHTML = `${rangeBar()}<div class="report">
      <section class="card"><div class="card-head"><h2>Welfare statistical report<small>${scopeName} · ${rangeName()} (${periodText()}) · generated ${new Date().toLocaleString("en-SG", { dateStyle: "medium", timeStyle: "short" })}</small></h2>
        <div class="row-btns no-print"><button class="btn ghost sm" data-export="all">Copy CSV</button></div></div>
        <p class="privacy">Built from check-in scores of recruits who opted in. No journal, Ask or Vent text is used. ${sb ? "Live data." : "Sample data."}</p>
        <h3>Key findings</h3><ul class="findings">
          <li>${hiNow} of ${ps.length.toLocaleString()} recruits (${fx(pc(hiNow, ps.length))}%) are at High or Severe hardship today, ${bands[3]} of them Severe. At the start of the period (${fmtD(from)}) it was ${hiStart}.</li>
          <li>Mean hardship over the ${rn} was ${fx(S.mean(meanH))} (95% CI ${fx(S.mean(meanH) - S.ci(meanH))} to ${fx(S.mean(meanH) + S.ci(meanH))}). ${pt ? `That is ${pt.diff >= 0 ? "up" : "down"} ${fx(Math.abs(pt.diff), 2)} points on the previous ${rn} (paired t = ${fx(pt.t, 2)}, ${pTxt(pt.p)}).` : "There is no earlier period of the same length to compare."}</li>
          <li>${worstG.g.name} has the highest mean score over the period (${fx(worstG.m)}, Cohen's d = ${fx(worstG.d, 2)} vs the rest, ${pTxt(worstG.t.p)}). Highest platoon: ${worstP.g.name} at ${fx(worstP.m)}.</li>
          <li>The highest ${unit} was ${span(peak)}, mean ${fx(peak.m)}${hasCamp(peak) ? ", overlapping a field camp" : ""}.</li>
          <li>Among recruits flagged today the largest score driver is ${topDriver[0][0].toLowerCase()} (${fx(topDriver[0][1] * 100, 0)}% of its maximum), then ${topDriver[1][0].toLowerCase()}. Sleep and mood correlate at r = ${fx(sleepMood, 2)}.</li>
          <li>${silent} recruits (${fx(pc(silent, ps.length))}%) have not checked in for 7 days. Silence is scored as a risk signal, not as wellbeing.</li>
        </ul></section>

      <section class="card"><h2>Sample and participation</h2><div class="scroll"><table class="t"><tbody>
        <tr><td>Enrolled recruits</td><td class="n">${enrolled.toLocaleString()}</td></tr>
        <tr><td>Opted in to welfare sharing</td><td class="n">${ps.length.toLocaleString()} (${fx(pc(ps.length, enrolled))}%)</td></tr>
        <tr><td>Check-ins in period (${len} days)</td><td class="n">${ciN.toLocaleString()}</td></tr>
        <tr><td>Mean check-ins per recruit</td><td class="n">${fx(ciN / ps.length)} of ${len} days (${fx(pc(ciN, ps.length * len), 0)}%)</td></tr>
        <tr><td>Checked in at least once in last 7 days</td><td class="n">${act7.toLocaleString()} (${fx(pc(act7, ps.length))}%)</td></tr>
        <tr><td>Silent for 7 days or more</td><td class="n">${silent}</td></tr></tbody></table></div></section>

      <section class="card"><h2>Descriptive statistics<small>Per-recruit averages over the ${rn}</small></h2><div class="scroll"><table class="t">
        <thead><tr><th>Measure</th><th class="n">n</th><th class="n">Mean</th><th class="n">SD</th><th class="n">95% CI</th><th class="n">Median</th><th class="n">IQR</th><th class="n">Range</th><th class="n">Skew</th></tr></thead><tbody>${desc}</tbody></table></div></section>

      <section class="card"><h2>Distribution of hardship scores today</h2><div class="chart">${histogram(sc)}</div>
        <div class="scroll"><table class="t"><thead><tr><th>Level</th><th>Score range</th><th class="n">Recruits</th><th class="n">Share</th><th class="n">95% CI of share</th><th class="n">At ${fmtD(from)}</th></tr></thead><tbody>
        ${bands.map((c, k) => { const p = c / ps.length, e = 1.96 * Math.sqrt(p * (1 - p) / ps.length) * 100, was = startW.filter(v => bandOf(v) === k).length; return `<tr><td>${pill(k)}</td><td>${BANDS[k].min}${k < 3 ? " to " + (BANDS[k + 1].min - 1) : " to 100"}</td><td class="n">${c}</td><td class="n">${fx(p * 100)}%</td><td class="n">${fx(Math.max(0, p * 100 - e))} to ${fx(p * 100 + e)}%</td><td class="n">${was}</td></tr>`; }).join("")}</tbody></table></div></section>

      <section class="card"><h2>Trend by ${unit}<small>Mean of each recruit's average score per ${unit}. Change tested with a paired t-test against the ${unit} before.</small></h2><div class="scroll"><table class="t">
        <thead><tr><th>${unitName}</th><th>Dates</th><th class="n">Mean</th><th class="n">95% CI</th><th class="n">High or Severe${unit === "day" ? "" : ", a day"}</th><th class="n">Check-in rate</th><th class="n">Change</th><th class="n">p</th></tr></thead><tbody>${trendRows}</tbody></table></div></section>

      <section class="card"><h2>Unit comparison<small>Mean score over the period for each ${st.co < 0 ? "company" : "platoon"} against the rest of ${st.co < 0 ? "the cohort" : "the company"} (Welch t-test). Level shares count recruit-days.</small></h2><div class="scroll"><table class="t">
        <thead><tr><th>${st.co < 0 ? "Company" : "Platoon"}</th><th class="n">n</th><th class="n">Mean</th><th class="n">SD</th>${BANDS.map(b => `<th class="n">${b.label}</th>`).join("")}<th class="n">Cohen's d</th><th class="n">p</th></tr></thead>
        <tbody>${gst.map(x => `<tr><td>${x.g.name}</td><td class="n">${x.a.length}</td><td class="n">${fx(x.m)}</td><td class="n">${fx(x.sd)}</td>${x.bb.map(c => `<td class="n">${fx(pc(c, x.days), 1)}%</td>`).join("")}<td class="n">${fx(x.d, 2)}</td><td class="n${x.t.p < .05 ? " sig" : ""}">${fmtP(x.t.p)}</td></tr>`).join("")}</tbody></table></div>
        <p class="small">One-way ANOVA across ${groups.length} groups: F(${av.d1}, ${av.d2}) = ${fx(av.F, 2)}, ${pTxt(av.p)}, eta squared = ${fx(av.eta, 3)}. ${av.p < .05 ? "Hardship differs between units by more than chance." : "No reliable difference between units."}</p></section>

      <section class="card"><h2>How check-in measures move together<small>Pearson r across ${withCI.length.toLocaleString()} recruits, averages over the ${rn}</small></h2><div class="scroll"><table class="t corr">
        <thead><tr><th></th>${cv.map(([n]) => `<th class="n">${n}</th>`).join("")}</tr></thead><tbody>${corr}</tbody></table></div>
        ${legend([["#b8523a", "Positive"], ["#2f6f8f", "Negative"]])}</section>

      <section class="card"><h2>What recruits say is weighing on them<small>Factor picked on low-mood check-ins over the ${rn}. Flagged means High or Severe at any point in the period (${everN} recruits).</small></h2><div class="scroll"><table class="t">
        <thead><tr><th>Factor</th><th class="n">Flagged recruits</th><th class="n">Share</th><th class="n">Others</th><th class="n">Share</th><th class="n">Ratio</th></tr></thead>
        <tbody>${fRows.map(f => `<tr><td>${f.n}</td><td class="n">${f.a.toLocaleString()}</td><td class="n">${fx(f.pa)}%</td><td class="n">${f.b.toLocaleString()}</td><td class="n">${fx(f.pb)}%</td><td class="n">${f.pb ? fx(f.pa / f.pb, 2) : "-"}</td></tr>`).join("")}</tbody></table></div></section>

      <section class="card"><h2>What drives the score today<small>Average points per component, flagged (${flg.length}) vs stable (${stb.length})</small></h2><div class="scroll"><table class="t">
        <thead><tr><th>Component</th><th class="n">Max</th><th class="n">Flagged</th><th class="n">Stable</th><th class="n">Gap</th></tr></thead>
        <tbody>${PARTS.map((x, j) => `<tr><td>${x[0]}</td><td class="n">${x[1]}</td><td class="n">${fx(pfl[j])}</td><td class="n">${fx(pstb[j])}</td><td class="n">${sign(fx(pfl[j] - pstb[j]))}</td></tr>`).join("")}</tbody></table></div></section>

      <section class="card"><h2>Method</h2><div class="small" style="display:grid;gap:8px">
        <p>Hardship score (0 to 100) uses each recruit's last 7 days of check-ins: low mood up to 30 points, high stress 25, sleep under 7 hours 15, low energy 10, mood falling against the week before 10, and check-ins dropping against the week before 10. Recruits with no recent check-ins keep their last known averages plus the drop-off points. A daily score exists for every recruit from day 7 after launch (${fmtD(WIN)} ${dateOf(WIN).getFullYear()}).</p>
        <p>Levels: Stable under ${BANDS[1].min}, Watch ${BANDS[1].min} to ${BANDS[2].min - 1}, High ${BANDS[2].min} to ${BANDS[3].min - 1}, Severe ${BANDS[3].min} and over. High and Severe raise a notification and open a case.</p>
        <p>Period figures average each recruit's daily scores across the period first, then across recruits, so every recruit counts once. Confidence intervals use the normal approximation. p-values are two-tailed. Many tests are shown, so treat single p-values near 0.05 with caution.</p>
        <p>Privacy: only recruits who opt in appear. Free text from Note, Ask and Vent never leaves the device. Admins see scores, factors picked from a fixed list, and case notes they write themselves.</p></div></section>
    </div>`;
  }

  /* ---------- drawer ---------- */
  function openDrawer(id) {
    const p = byId[id]; if (!p) return;
    if (!st.open) lastFocus = document.activeElement;
    st.open = id; const sc = scoreAt(p.i, TODAY), b = bandOf(sc.score), c = caseOf(p), d7 = sc.score - H[p.i * D + TODAY - 7];
    const rows = []; for (let d = TODAY; d > TODAY - 7; d--) { const k = p.i * D + d; rows.push(`<tr><td>${fmtD(d)}</td>${mood[k] ? `<td class="n">${mood[k]}</td><td class="n">${stress[k]}</td><td class="n">${energy[k]}</td><td class="n">${fx(sleep2[k] / 2)}</td><td>${factor[k] >= 0 ? FACTORS[factor[k]] : "-"}</td>` : `<td colspan="5" class="muted">No check-in</td>`}</tr>`); }
    const dr = $("drawer");
    dr.innerHTML = `
      <div class="d-head"><div>${pill(b)}<h2>${p.name ? esc(p.name) : p.id}</h2><p class="muted small">${p.name ? p.id + " · " : ""}${p.unit}${p.section ? " · " + esc(p.section) : ""} · ${coName(p.co)} · last check-in ${ago(lastSeen(p)).toLowerCase()}</p></div><button class="btn quiet sm" data-close>Close</button></div>
      <p class="privacy">Check-in scores only. Journal, Ask and Vent entries stay on the recruit's device.</p>
      <div class="d-score"><span class="big">${sc.score}</span><span class="muted">of 100 hardship</span><span class="delta ${d7 > 0 ? "up" : "down"}">${sign(d7)} vs 7 days ago</span></div>
      <div class="chart">${personChart(p)}</div>
      <section><h3>What is driving the score</h3>${sc.parts.map((v, j) => `<div class="part"><span>${PARTS[j][0]}</span><span class="track"><i style="width:${R(v / PARTS[j][1] * 100)}%"></i></span><b>${fx(v, 0)}/${PARTS[j][1]}</b></div>`).join("")}
        ${reasons(sc).length ? `<p class="small muted">${reasons(sc).join(" · ")}</p>` : ""}</section>
      <section><h3>Last 7 days</h3><div class="scroll"><table class="t"><thead><tr><th>Date</th><th class="n">Mood</th><th class="n">Stress</th><th class="n">Energy</th><th class="n">Sleep h</th><th>Weighing on them</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></section>
      <section class="case"><h3>Case</h3><p>Status: <b>${STATUS[c.status]}</b>${c.to ? " · " + esc(c.to) : ""}</p>
        <div class="row-btns">
          ${c.status === "open" ? `<button class="btn sm" data-act="ack">Acknowledge</button>` : ""}
          <label class="sr" for="assignTo">Assign to</label><select id="assignTo">${ASSIGNEES.map(a => `<option${a === c.to ? " selected" : ""}>${a}</option>`).join("")}</select>
          <button class="btn ghost sm" data-act="assigned">Assign</button>
          ${c.status !== "resolved" ? `<button class="btn quiet sm" data-act="resolved">Mark resolved</button>` : `<button class="btn quiet sm" data-act="open">Reopen</button>`}
        </div>
        <label class="small muted" for="caseNote">Admin note (never shown to the recruit)</label><textarea id="caseNote" rows="3">${esc(c.note || "")}</textarea>
        <div><button class="btn ghost sm" data-act="note">Save note</button></div>
        ${(c.log || []).length ? `<ol class="log">${c.log.slice().reverse().map(l => `<li><b>${new Date(l.ts).toLocaleString("en-SG", { dateStyle: "medium", timeStyle: "short" })}</b> ${esc(l.text)}</li>`).join("")}</ol>` : ""}
      </section>`;
    dr.hidden = false; $("scrim").hidden = false; dr.querySelector("[data-close]").focus();
    notes.forEach(n => { if (n.id === id) n.read = true; }); chrome();
  }
  function closeDrawer() { $("drawer").hidden = true; $("scrim").hidden = true; st.open = null; if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }
  function caseAction(act) {
    const p = byId[st.open], c = { ...caseOf(p), log: (caseOf(p).log || []).slice() }, ts = Date.now();
    if (act === "note") { c.note = $("caseNote").value.slice(0, 2000); c.log.push({ ts, text: "Note updated" }); }
    else if (act === "assigned") { c.status = "assigned"; c.to = $("assignTo").value; c.log.push({ ts, text: "Assigned to " + c.to }); }
    else { c.status = act; c.log.push({ ts, text: STATUS[act] }); }
    cases[p.id] = c; store.set("admin.cases", cases); openDrawer(p.id);
    if (st.tab === "flagged") renderFlagTable(); else if (st.tab === "overview") renderOverview();
    toast(`<b>${p.id}</b> ${act === "note" ? "note saved" : "marked " + STATUS[c.status].toLowerCase()}`);
  }

  /* ---------- notifications ---------- */
  function seedNotes() {
    people.forEach(p => { const a = bandOf(H[p.i * D + TODAY - 1]), b = bandOf(now(p)); if (b >= 2 && b > a) notes.push({ id: p.id, from: a, to: b, score: now(p), ts: 0 }); });
    notes.sort((x, y) => y.to - x.to || y.score - x.score).forEach((n, k) => { n.ts = Date.now() - ((k * 37) % 1380 + 5) * 6e4; n.read = caseOf(byId[n.id]).status !== "open"; });
    notes.sort((x, y) => y.ts - x.ts);
  }
  const noteText = n => `<b>${n.id}</b> (${byId[n.id].unit}) moved from ${BANDS[n.from].label} to ${BANDS[n.to].label}, score ${n.score}`;
  const timeAgo = ts => { const m = Math.round((Date.now() - ts) / 6e4); return m < 1 ? "Just now" : m < 60 ? m + " min ago" : Math.round(m / 60) + " h ago"; };
  function renderNotif() {
    const unread = notes.filter(n => !n.read).length;
    $("notif").innerHTML = `<div class="notif-head"><b>Notifications</b><span class="row-btns">${unread ? `<button class="btn quiet sm" data-readall>Mark all read</button>` : ""}</span></div>
      ${notes.slice(0, 60).map((n, k) => `<button class="item${n.read ? "" : " unread"}" data-note="${k}">${pill(n.to)}<span>${noteText(n)}</span><small>${timeAgo(n.ts)}</small></button>`).join("") || `<p class="muted small" style="padding:16px">No notifications.</p>`}`;
  }
  function chrome() {
    const unread = notes.filter(n => !n.read).length, active = scope().filter(p => bandOf(now(p)) >= 2 && caseOf(p).status === "open").length;
    $("bellCount").textContent = unread ? (unread > 99 ? "99+" : unread) : "";
    $("bell").setAttribute("aria-label", `Notifications, ${unread} unread`);
    $("flagCount").textContent = active || "";
    const mc = missing().length; $("missCount").textContent = mc || ""; $("missCount").setAttribute("aria-label", mc + " not done");
    $("refreshBtn").hidden = !st.pending; $("refreshBtn").textContent = st.pending + (st.pending === 1 ? " new check-in" : " new check-ins") + " · Refresh";
    $("liveBtn").innerHTML = `<span class="live-dot ${st.live ? "on" : "off"}"></span> ${st.live ? "Live" : "Paused"}`;
    $("liveBtn").setAttribute("aria-pressed", st.live);
    if (!$("notif").hidden) renderNotif();
  }
  function toast(html, openId) {
    const el = document.createElement("div"); el.className = "ntoast";
    el.innerHTML = `<div>${html}</div><div class="row-btns">${openId ? `<button class="btn ghost sm" data-open="${openId}">View</button>` : ""}<button class="btn quiet sm" aria-label="Dismiss">Close</button></div>`;
    el.querySelector("[aria-label=Dismiss]").onclick = () => el.remove();
    $("toasts").prepend(el); while ($("toasts").children.length > 3) $("toasts").lastChild.remove();
    setTimeout(() => el.remove(), 9000);
  }

  /* simulated live feed: one recruit checks in every few seconds */
  function tick() {
    const r = Math.random, risky = r() < .35, pool = risky ? people.filter(p => { const b = bandOf(now(p)); return b === 1 || b === 2; }) : people;
    const p = pool[Math.floor(r() * pool.length)], k = p.i * D + TODAY, before = bandOf(now(p)), pick = (a, n) => a + Math.floor(r() * n);
    mood[k] = risky ? pick(1, 2) : pick(2, 4); stress[k] = risky ? pick(4, 2) : pick(1, 4); energy[k] = risky ? pick(1, 2) : pick(2, 3);
    sleep2[k] = risky ? pick(7, 3) : pick(11, 5); factor[k] = mood[k] <= 2 ? pick(0, FACTORS.length) : -1;
    H[k] = scoreAt(p.i, TODAY).score; st.pending++;
    const after = bandOf(H[k]);
    if (after >= 2 && after > before) {
      const n = { id: p.id, from: before, to: after, score: H[k], ts: Date.now(), read: false }; notes.unshift(n);
      toast(`${pill(after)}<p>${noteText(n)}</p>`, p.id);
    }
    chrome();
  }
  const setLive = on => { st.live = on; clearInterval(liveTimer); if (on) liveTimer = setInterval(sb ? tickReal : tick, sb ? 30000 : 4000); chrome(); };

  /* live mode: recruits who share, read from Supabase (row level security only returns those) */
  let sb = null, client = null, rowCount = 0; // sb is null in demo mode; client keeps the sign-in
  async function pages(q) { const out = []; for (let f = 0; ; f += 1000) { const { data, error } = await q().range(f, f + 999); if (error) throw error; out.push(...data); if (data.length < 1000) return out; } }
  async function fetchReal() {
    const since = new Date(t0.getTime() - TODAY * DAY), iso = since.getFullYear() + "-" + String(since.getMonth() + 1).padStart(2, "0") + "-" + String(since.getDate()).padStart(2, "0");
    const [pr, ck, cnt] = await Promise.all([
      pages(() => sb.from("profiles").select("id,name,company,platoon,section").eq("share", true).order("id")),
      pages(() => sb.from("checkins").select("user_id,day,mood,stress,energy,factor").gte("day", iso).order("user_id").order("day")),
      sb.rpc("recruit_count")]);
    loadReal(pr, ck); fillUnits(); rowCount = ck.length; ENROLLED = cnt.data ?? people.length;
  }
  async function tickReal() {
    const before = new Map(people.map(p => [p.id, bandOf(now(p))])), n0 = rowCount;
    try { await fetchReal(); } catch { return; } // offline: try again next tick
    people.forEach(p => {
      const a = before.get(p.id) ?? 0, b = bandOf(now(p)); if (b < 2 || b <= a) return;
      const n = { id: p.id, from: a, to: b, score: now(p), ts: Date.now(), read: false }; notes.unshift(n);
      toast(`${pill(b)}<p>${noteText(n)}</p>`, p.id);
    });
    st.pending += Math.max(0, rowCount - n0); chrome();
  }

  /* ---------- Not done today ---------- */
  function renderMissing() {
    const ps = scope(), miss = missing().sort((a, b) => lastDay(a) - lastDay(b) || a.unit.localeCompare(b.unit)), hidden = sb ? Math.max(0, ENROLLED - people.length) : 0, MAX = 300;
    const row = p => { const ld = lastDay(p); return `<tr class="trow"><td class="id"><button data-open="${p.id}">${p.name ? esc(p.name) : p.id}</button></td><td>${unitOf(p)}</td><td>${ago(ld)}</td><td class="n">${ld < 0 ? "-" : TODAY - ld}</td></tr>`; };
    view.innerHTML = `<p class="privacy">Recruits who share check-ins and have not answered today's questions. Only whether they checked in is used here.</p>
      <section class="card"><div class="card-head"><h2>Not done today<small>${fmtD(TODAY)}: ${miss.length} of ${ps.length} recruits sharing check-ins have not answered yet.${hidden ? ` ${hidden} more signed up without sharing, so they cannot be listed by name.` : ""}</small></h2>${miss.length ? `<button class="btn ghost sm" data-copymiss>Copy list</button>` : ""}</div>
      ${miss.length ? `<div class="scroll"><table class="t"><thead><tr><th>Recruit</th><th>Unit</th><th>Last check-in</th><th class="n">Days missed</th></tr></thead><tbody>${miss.slice(0, MAX).map(row).join("")}</tbody></table></div>${miss.length > MAX ? `<p class="muted small">Showing the first ${MAX}. Copy list has all ${miss.length}.</p>` : ""}` : `<p class="muted">Everyone sharing check-ins has answered today.</p>`}</section>`;
  }
  function copyMissing() {
    const miss = missing(), txt = `Not done today (${fmtD(TODAY)}): ${miss.length}\n` + miss.map(p => `- ${p.name || p.id}, ${p.unit}${p.section ? ", " + p.section : ""} (last check-in: ${ago(lastDay(p)).toLowerCase()})`).join("\n");
    navigator.clipboard.writeText(txt).then(() => toast(`Copied ${miss.length} names. Paste into WhatsApp or a message.`), () => toast("This browser blocked the clipboard. Try again from a desktop browser."));
  }

  /* ---------- export ---------- */
  function exportCsv(kind) {
    const rows = kind === "flagged" ? flaggedRows().map(r => r.p) : scope();
    const from = pFrom(), lines = [["id", "unit", "score", "level", "change_period", "peak_period", "mean_period", "checkins_period", "mood_7d", "stress_7d", "energy_7d", "sleep_7d", "last_checkin", "case_status", "assigned_to", "reasons"].join(",")];
    rows.forEach(p => { const sc = scoreAt(p.i, TODAY), w = sc.cur, c = caseOf(p), ls = lastSeen(p), ps = pstats(p, from, TODAY); lines.push([p.id, p.unit, sc.score, BANDS[bandOf(sc.score)].label, sc.score - H[p.i * D + from], ps.pk, fx(ps.h, 1), ps.n, fx(w.m, 2), fx(w.s, 2), fx(w.e, 2), fx(w.sl, 2), ls < 0 ? "" : dateOf(ls).toISOString().slice(0, 10), STATUS[c.status], c.to || "", reasons(sc).join("; ")].map(v => `"${String(v).replace(/"/g, '""')}"`).join(",")); });
    // shared links block downloads, so the CSV goes to the clipboard instead
    navigator.clipboard.writeText(lines.join("\n")).then(() => toast(`Copied ${rows.length.toLocaleString()} rows as CSV (${rangeName().toLowerCase()}). Paste into Excel or Sheets.`), () => toast("This browser blocked the clipboard. Try again from a desktop browser."));
  }

  /* ---------- wiring ---------- */
  function render() {
    document.querySelectorAll("[role=tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === st.tab));
    if (sb && !people.length) return empty();
    st.pending = 0; ({ overview: renderOverview, flagged: renderFlagged, missing: renderMissing, report: renderReport })[st.tab](); chrome();
  }
  const fillUnits = () => { $("unit").innerHTML = `<option value="-1">All companies</option>` + COMPANIES.map((c, k) => `<option value="${k}">${coName(k)}</option>`).join(""); $("unit").value = st.co; };
  fillUnits();
  document.addEventListener("click", e => {
    const t = e.target.closest("button, [data-open], [data-tab]"); if (!t) { if (!$("notif").hidden && !e.target.closest("#notif")) { $("notif").hidden = true; $("bell").setAttribute("aria-expanded", false); } return; }
    const ds = t.dataset;
    if (ds.tab) { st.tab = ds.tab; st.show = 60; render(); window.scrollTo(0, 0); }
    else if (ds.open) openDrawer(ds.open);
    else if ("close" in ds) closeDrawer();
    else if (ds.act) caseAction(ds.act);
    else if (ds.band) { const k = +ds.band; st.bands.has(k) ? st.bands.delete(k) : st.bands.add(k); t.setAttribute("aria-pressed", st.bands.has(k)); st.show = 60; renderFlagTable(); }
    else if ("more" in ds) { st.show += 60; renderFlagTable(); }
    else if (ds.range) { st.range = +ds.range; st.show = 60; render(); }
    else if (ds.export) exportCsv(ds.export);
    else if ("copymiss" in ds) copyMissing();
    else if (ds.note) { const n = notes[+ds.note]; $("notif").hidden = true; openDrawer(n.id); }
    else if ("readall" in ds) { notes.forEach(n => { n.read = true; }); chrome(); }
    else if (t.id === "bell") { const open = $("notif").hidden; $("notif").hidden = !open; t.setAttribute("aria-expanded", open); if (open) renderNotif(); }
    else if (t.id === "liveBtn") setLive(!st.live);
    else if (t.id === "refreshBtn") render();
    else if (t.id === "dataBtn") { store.set("admin.demo", !store.get("admin.demo", false)); location.reload(); }
    else if (t.id === "outBtn") client.auth.signOut().then(() => location.reload());
    else if (t.id === "themeBtn") { const nt = theme() === "dark" ? "light" : "dark"; setTheme(nt); store.set("settings", { ...store.get("settings", {}), theme: nt }); render(); }
    if (!e.target.closest("#notif, #bell")) { $("notif").hidden = true; $("bell").setAttribute("aria-expanded", false); }
  });
  $("scrim").onclick = closeDrawer;
  document.addEventListener("keydown", e => { if (e.key === "Escape") { if (st.open) closeDrawer(); $("notif").hidden = true; } });
  document.addEventListener("change", e => {
    if (e.target.id === "unit") { st.co = +e.target.value; st.show = 60; render(); }
    else if (e.target.id === "fStatus") { st.status = e.target.value; renderFlagTable(); }
    else if (e.target.id === "fSort") { st.sort = e.target.value; renderFlagTable(); }
  });
  document.addEventListener("input", e => { if (e.target.id === "fq") { st.q = e.target.value; st.show = 60; renderFlagTable(); } });
  const tip = $("tip");
  document.addEventListener("pointermove", e => {
    const el = e.target.closest && e.target.closest("[data-tip]"); if (!el) { tip.hidden = true; return; }
    tip.innerHTML = el.dataset.tip; tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = clamp(e.clientX + 14, 8, innerWidth - w - 8) + "px"; tip.style.top = (e.clientY - h - 12 < 8 ? e.clientY + 18 : e.clientY - h - 12) + "px";
  });

  const empty = () => { view.innerHTML = `<section class="card" style="max-width:560px;margin:40px auto"><h2>No recruits are sharing yet</h2><p class="muted">Scores appear here once recruits sign up in the Ordinal app and turn on <b>Share check-in scores</b> in Settings. Switch to <b>Demo data</b> above to see the dashboard with sample recruits.</p></section>`; chrome(); };
  (async () => {
    if (ORD_DEMO) { $("dataBtn").hidden = $("outBtn").hidden = true; setTimeout(() => { generate(); seedNotes(); render(); setLive(true); }, 30); return; } // let the skeleton paint first
    sb = client = supabase.createClient(ORD_SB.url, ORD_SB.key);
    const { data } = await sb.auth.getSession();
    if (!data.session) { ordAuthScreen(sb, { recruit: false, sub: "Welfare staff only. Recruits sign in through the Ordinal app." }); return; }
    const { data: ok, error } = await sb.rpc("is_admin");
    if (!ok) {
      view.innerHTML = `<section class="card" style="max-width:560px;margin:40px auto"><h2>${error ? "Could not reach the server" : "This account is not an admin"}</h2><p class="muted">${error ? "Check your connection and reload." : "Signed in as " + esc(data.session.user.email) + ". Ask the Ordinal owner to add this email as an admin."}</p></section>`;
      $("dataBtn").hidden = true; return;
    }
    const demo = store.get("admin.demo", false);
    $("dataBtn").textContent = demo ? "Demo data" : "Live data"; $("dataBtn").setAttribute("aria-pressed", demo);
    $("dataBtn").title = demo ? "Showing sample recruits. Click for live data." : "Showing recruits who share. Click for sample data.";
    if (demo) { sb = null; generate(); seedNotes(); render(); setLive(true); return; }
    st.co = 0; // one real company: open on it so the report compares its platoons
    try { await fetchReal(); } catch { view.innerHTML = `<section class="card" style="max-width:560px;margin:40px auto"><h2>Could not load check-ins</h2><p class="muted">Check your connection and reload.</p></section>`; return; }
    if (!people.length) empty(); else render();
    setLive(true);
  })();
}
