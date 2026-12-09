// Simulated-learner evaluation of the diagnosis.  usage: node scripts/evaluate.mjs [N] > data/results.json
// Each simulated learner holds one of the 32 models and answers with noise. We measure how often the
// diagnosis recovers the model, for three ways of choosing 8 questions, under several kinds of noise.
import { STATES, FACETS, predict, options, stateName, CONSUME } from "../src/circuit.js";
import { ITEMS, BOOK, BOOK2, byId } from "../src/items.js";
import { uniform, update, nextItem, marginals, mapState, mapClass, CLASS, SLIP, TABLE, fit, bestFixed } from "../src/diagnose.js";
const NS = STATES.length;
// facets that can be told apart for a learner in state s (sequential reasoning is invisible to a constant-current thinker)
const ident = s => FACETS.filter((f, j) => !(f === "SEQ" && (s & 1)));
const BEST = bestFixed(8);

const N = +(process.argv[2] || 3000);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function wilson(k, n) { const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [+(c - h).toFixed(4), +(c + h).toFixed(4)]; }

// Learner: true state s; per item, with prob q they reason with a neighbouring model (one facet flipped:
// misconceptions are context-dependent), with prob slip they pick a different option at random.
function makeLearner(s, R, { slip, q, k }) {
  const cache = {};
  return item => {
    let st = s;
    if (q && R() < q) st = s ^ (1 << Math.floor(R() * FACETS.length));
    const key = item.id + ":" + st;
    let a = cache[key];
    if (!a) a = cache[key] = (k === CONSUME ? TABLE[item.id][st] : predict(item, { ...STATES[st], k }));
    if (R() < slip) { const o = options(item).filter(x => x !== a); a = o[Math.floor(R() * o.length)]; }
    return a;
  };
}

function run(policy, learner, R, steps, assume = SLIP.unsure) {
  let post = uniform(); const asked = new Set(), trace = [];
  for (let t = 0; t < steps; t++) {
    let it;
    if (policy === "adaptive") it = nextItem(post, asked).item;
    else if (policy === "book") it = byId[BOOK[t % BOOK.length]];
    else if (policy === "book2") it = byId[BOOK2[t % BOOK2.length]];
    else if (policy === "bestfixed") it = byId[BEST[t % BEST.length]];
    else { const left = ITEMS.filter(i => !asked.has(i.id)); it = left[Math.floor(R() * left.length)]; }
    asked.add(it.id);
    post = update(post, it, learner(it), assume);
    trace.push(post);
  }
  return trace;
}

const CONDS = [
  { name: "matched", slip: 0.05, q: 0, k: CONSUME },
  { name: "noisy", slip: 0.15, q: 0, k: CONSUME },
  { name: "very noisy", slip: 0.25, q: 0, k: CONSUME },
  { name: "inconsistent", slip: 0.10, q: 0.2, k: CONSUME },
  { name: "weak use-up (k=0.15)", slip: 0.10, q: 0, k: 0.15 },
  { name: "strong use-up (k=0.5)", slip: 0.10, q: 0, k: 0.5 },
  { name: "says Sure, slips 15%", slip: 0.15, q: 0, k: CONSUME, assume: SLIP.sure },
  { name: "says Guessing, slips 5%", slip: 0.05, q: 0, k: CONSUME, assume: SLIP.guess },
  { name: "skewed class, slips 15%", slip: 0.15, q: 0, k: CONSUME, skew: true },
];

// A skewed population (closer to a real class than a balanced one): 30% physics, 50% one idea
// (10% each), 15% two ideas, 5% three or more. Ghostwire still starts from a uniform prior.
const POP = STATES.map((_, k) => { const b = FACETS.filter((_, j) => (k >> j) & 1).length; return b === 0 ? 0.30 : b === 1 ? 0.10 : b === 2 ? 0.15 / 10 : 0.05 / 16; });
function draw(R) { let u = R(), k = 0; for (; k < NS - 1; k++) { u -= POP[k]; if (u < 0) break; } return k; }
const POLICIES = ["adaptive", "bestfixed", "book2", "book", "random"];
const STEPS = 12;
const out = { N, consume: CONSUME, slipAssumed: SLIP.unsure, items: ITEMS.length, book: BOOK, book2: BOOK2, bestFixed: BEST, conds: [] };

for (const [ci, cond] of CONDS.entries()) {
  const res = { ...cond, policies: {} };
  for (const pol of POLICIES) {
    const R = rng(1000 + ci * 10 + POLICIES.indexOf(pol));
    const steps = ["book", "book2", "bestfixed"].includes(pol) ? 8 : STEPS;
    const exact = Array(steps).fill(0), facet = Array(steps).fill(0);
    let conf8 = 0; const perState = Array(NS).fill(0).map(() => [0, 0]);
    const calib = Array(10).fill(0).map(() => [0, 0]);
    for (let n = 0; n < N; n++) {
      const s = cond.skew ? draw(R) : n % NS; // balanced over the 32 models, or the skewed class
      const tr = run(pol, makeLearner(s, R, cond), R, steps, cond.assume ?? SLIP.unsure);
      tr.forEach((post, t) => {
        if (mapClass(post).cls === CLASS[s]) exact[t]++;
        const mg = marginals(post), id = ident(s); facet[t] += id.filter(f => (mg[f] > 0.5) === !!((s >> FACETS.indexOf(f)) & 1)).length / id.length;
      });
      const p8 = tr[7], c8 = mapClass(p8), ok8 = c8.cls === CLASS[s];
      perState[s][1]++; if (ok8) perState[s][0]++;
      const b = Math.min(9, Math.floor(c8.p * 10)); calib[b][1]++; if (ok8) calib[b][0]++;
      conf8 += c8.p;
    }
    res.policies[pol] = {
      exact: exact.map(x => +(x / N).toFixed(4)), facet: facet.map(x => +(x / N).toFixed(4)),
      exact8: +(exact[7] / N).toFixed(4), exact8CI: wilson(exact[7], N), facet8: +(facet[7] / N).toFixed(4),
      meanConfidence8: +(conf8 / N).toFixed(4),
      perState8: perState.map(([k, n], s) => ({ state: stateName(STATES[s]), acc: +(k / n).toFixed(3) })),
      calibration8: calib.map(([k, n], b) => ({ bin: `${b * 10}-${b * 10 + 10}%`, n, acc: n ? +(k / n).toFixed(3) : null })),
    };
    process.stderr.write(`${cond.name.padEnd(22)} ${pol.padEnd(9)} exact@8 ${(exact[7] / N * 100).toFixed(1)}%  facets@8 ${(facet[7] / N * 100).toFixed(1)}%\n`);
  }
  out.conds.push(res);
}

// The app as shipped: adaptive, stop after 5+ questions once 90% sure, at most 8; then the fit check.
// Also random responders (answer uniformly at random) to see how often the fit check catches them.
{
  const app = [];
  // "systematic, unmodelled": each learner has their own fixed answer key (consistent, 5% slips) that is
  // not built from the five ideas, a stand-in for a systematic misconception outside the model set.
  const UNMOD = -2;
  for (const [ci, cond] of [[1, CONDS[1]], [3, CONDS[3]], [-1, { name: "random responders" }], [UNMOD, { name: "systematic, unmodelled" }], [UNMOD - 1, { name: "one of the 32 + an unmodelled idea on 25% of circuits" }]]) {
    const R = rng(500 + ci); let hit = 0, qs = 0, flagged = 0;
    for (let n = 0; n < N; n++) {
      const s = n % NS;
      let L;
      if (ci === -1) L = it => { const o = options(it); return o[Math.floor(R() * o.length)]; };
      else if (ci === UNMOD) { const key = {}; L = it => { const o = options(it); const a = key[it.id] ??= o[Math.floor(R() * o.length)]; if (R() < 0.05) { const r = o.filter(x => x !== a); return r[Math.floor(R() * r.length)]; } return a; }; }
      else if (ci === UNMOD - 1) { const base = makeLearner(s, R, CONDS[0]), key = {}; L = it => { if (!(it.id in key)) { const o = options(it); key[it.id] = R() < 0.25 ? o[Math.floor(R() * o.length)] : null; } return key[it.id] ?? base(it); }; }
      else L = makeLearner(s, R, cond);
      let post = uniform(); const asked = new Set(), hist = [];
      while (true) {
        const it = nextItem(post, asked).item; asked.add(it.id);
        const a = L(it); hist.push({ id: it.id, ans: a }); post = update(post, it, a, SLIP.unsure);
        if (hist.length >= 8 || (hist.length >= 5 && mapClass(post).p >= 0.9)) break;
      }
      qs += hist.length; if (mapClass(post).cls === CLASS[s]) hit++; if (!fit(post, hist).ok) flagged++;
    }
    app.push({ learners: cond.name, exact: ci < 0 && ci !== UNMOD - 1 ? null : +(hit / N).toFixed(4), meanQuestions: +(qs / N).toFixed(2), flaggedNoFit: +(flagged / N).toFixed(4) });
    process.stderr.write(`app policy, ${cond.name}: exact ${(hit / N * 100).toFixed(1)}%, ${(qs / N).toFixed(2)} questions, flagged ${(flagged / N * 100).toFixed(1)}%\n`);
  }
  out.app = app;
}

// Score-only baseline: how well can the model be guessed from the 8-item quiz score alone?
{
  const R = rng(77), cond = CONDS[1], counts = {};
  for (let n = 0; n < N; n++) {
    const s = n % NS, L = makeLearner(s, R, cond);
    const score = BOOK.filter(id => L(byId[id]) === TABLE[id][0]).length;
    ((counts[score] ||= Array(NS).fill(0))[CLASS[s]])++;
  }
  let hit = 0; const rows = [];
  for (const [score, c] of Object.entries(counts)) {
    const best = c.indexOf(Math.max(...c)); hit += c[best];
    rows.push({ score: +score, learners: c.reduce((a, b) => a + b, 0), modelsPresent: c.filter(x => x >= Math.max(3, 0.03 * c.reduce((a, b) => a + b, 0))).length, bestGuess: stateName(STATES[best]) });
  }
  out.scoreOnly = { cond: cond.name, exact: +(hit / N).toFixed(4), exactCI: wilson(hit, N), byScore: rows };
  process.stderr.write(`score-only guess from quiz score: ${(hit / N * 100).toFixed(1)}%\n`);
}

// Noise-free audit of the quiz itself.
out.audit = STATES.map((f, k) => ({
  state: stateName(f),
  bookScore: BOOK.filter(id => TABLE[id][k] === TABLE[id][0]).length,
  bankScore: ITEMS.filter(i => TABLE[i.id][k] === TABLE[i.id][0]).length,
}));
const sig = ids => k => ids.map(id => TABLE[id][k]).join();
out.distinct = { book: new Set(STATES.map((_, k) => sig(BOOK)(k))).size, book2: new Set(STATES.map((_, k) => sig(BOOK2)(k))).size, bestFixed: new Set(STATES.map((_, k) => sig(BEST)(k))).size, bank: new Set(STATES.map((_, k) => sig(ITEMS.map(i => i.id))(k))).size };
out.classes = new Set(CLASS).size;
out.nonDiscriminating = ITEMS.filter(i => new Set(TABLE[i.id]).size === 1).map(i => i.id);
console.log(JSON.stringify(out));
