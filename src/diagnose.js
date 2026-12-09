// Bayesian diagnosis over the 16 models, with adaptive item choice by expected information gain.
import { STATES, FACETS, predict, options } from "./circuit.js";
import { ITEMS } from "./items.js";

// slip: chance a learner answers against their own model (careless, guessing, context effects).
// Confidence changes it: "sure" answers are trusted more than "guessing" ones.
export const SLIP = { sure: 0.06, unsure: 0.15, guess: 0.35 };

// Precompute every model's answer to every item.
export const TABLE = Object.fromEntries(ITEMS.map(it => [it.id, STATES.map(f => predict(it, f))]));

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
