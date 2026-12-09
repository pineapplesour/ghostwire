// Bayesian diagnosis over the 32 models, with adaptive item choice by expected information gain.
import { STATES, FACETS, predict, options } from "./circuit.js";
import { ITEMS } from "./items.js";

// slip: chance a learner answers against their own model (careless, guessing, context effects).
// Confidence changes it: "sure" answers are trusted more than "guessing" ones.
export const SLIP = { sure: 0.06, unsure: 0.15, guess: 0.35 };

// Precompute every model's answer to every item.
export const TABLE = Object.fromEntries(ITEMS.map(it => [it.id, STATES.map(f => predict(it, f))]));

// Models that answer every question in the bank identically cannot be told apart by any test built
// from it (e.g. a constant-current thinker shows no extra sign of sequential reasoning). They form one class.
const SIG = STATES.map((_, k) => ITEMS.map(it => TABLE[it.id][k]).join());
export const CLASS = STATES.map((_, k) => SIG.indexOf(SIG[k]));
export function mapClass(post) {
  const mass = {};
  post.forEach((p, k) => { mass[CLASS[k]] = (mass[CLASS[k]] || 0) + p; });
  let best = null;
  for (const [c, m] of Object.entries(mass)) if (best === null || m > mass[best]) best = c;
  return { cls: +best, p: mass[best] };
}

export function likelihood(item, answer, slip) {
  const n = options(item).length;
  return TABLE[item.id].map(p => (p === answer ? 1 - slip : slip / (n - 1)));
}

export function uniform() { return STATES.map(() => 1 / STATES.length); }

export function update(post, item, answer, slip = SLIP.unsure) {
  const L = likelihood(item, answer, slip);
  const q = post.map((p, k) => p * L[k]);
  const z = q.reduce((a, b) => a + b, 0);
  return q.map(x => x / z);
}

export function entropy(p) {
  return -p.reduce((a, x) => a + (x > 0 ? x * Math.log2(x) : 0), 0);
}

// Expected entropy drop of the posterior if this item is asked.
export function infoGain(post, item, slip = SLIP.unsure) {
  const H = entropy(post);
  let eH = 0;
  for (const a of options(item)) {
    const L = likelihood(item, a, slip);
    const joint = post.map((p, k) => p * L[k]);
    const pa = joint.reduce((x, y) => x + y, 0);
    if (pa > 0) eH += pa * entropy(joint.map(x => x / pa));
  }
  return H - eH;
}

export function nextItem(post, asked, slip = SLIP.unsure, bank = ITEMS) {
  let best = null, bestG = -1;
  for (const it of bank) {
    if (asked.has(it.id)) continue;
    const g = infoGain(post, it, slip);
    if (g > bestG + 1e-12) { best = it; bestG = g; }
  }
  return best ? { item: best, gain: bestG } : null;
}

export function marginals(post) {
  return Object.fromEntries(FACETS.map((name, j) => [name, post.reduce((a, p, k) => a + ((k >> j) & 1 ? p : 0), 0)]));
}

export function mapState(post) {
  let k = 0;
  post.forEach((p, i) => { if (p > post[k]) k = i; });
  return k;
}

// Which pairs of models does this item tell apart? (for the "why this question" panel)
export function splits(item) {
  const groups = {};
  TABLE[item.id].forEach((a, k) => { (groups[a] ||= []).push(k); });
  return groups;
}

// Model-fit check: how many answers disagree with the best model's predictions?
// Flag "none of my models fit" when that is at least max(2, 30% of answers).
// Thresholds are checked in scripts/evaluate.mjs (false alarms on in-model learners, hits on random responders).
export function fit(post, hist) {
  const m = mapState(post);
  const miss = hist.filter(h => TABLE[h.id][m] !== h.ans).length;
  const limit = Math.max(2, Math.ceil(0.3 * hist.length));
  return { model: m, miss, n: hist.length, ok: miss < limit };
}

// A fixed (non-adaptive) 8-question test chosen to be as informative as possible for a
// uniform population: greedy maximisation of the entropy of the noisy answer pattern.
export function bestFixed(n = 8, slip = SLIP.unsure, bank = ITEMS) {
  const chosen = [];
  let groups = [{ w: STATES.map(() => 1 / STATES.length) }]; // weight vectors per answer pattern
  const H = ws => -ws.reduce((a, w) => { const z = w.reduce((x, y) => x + y, 0); return a + (z > 0 ? z * Math.log2(z) : 0); }, 0);
  for (let t = 0; t < n; t++) {
    let best = null, bestH = -1, bestG = null;
    for (const it of bank) {
      if (chosen.includes(it.id)) continue;
      const next = [];
      for (const g of groups) for (const a of options(it)) { const L = likelihood(it, a, slip); next.push({ w: g.w.map((p, k) => p * L[k]) }); }
      const h = H(next.map(g => g.w));
      if (h > bestH + 1e-12) { best = it; bestH = h; bestG = next; }
    }
    chosen.push(best.id); groups = bestG;
  }
  return chosen;
}
