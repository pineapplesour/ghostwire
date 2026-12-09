// Circuits as series-parallel trees, and a family of "mental model" solvers.
//
// Notation (tiny DSL):  A, B, C ... identical bulbs   w  a bare wire (short)
//                       s(x, y, ...) series, in order from the battery's + terminal
//                       p(x, y, ...) parallel branches
// A circuit is one ideal battery driving one body tree.
//
// A learner's model is five yes/no "facets" (each one a documented misconception):
//   CC    battery is a constant-current source (instead of a fixed voltage)
//   USE   current is used up by each bulb it passes (instead of conserved)
//   EQ    current splits equally at a junction (instead of by branch resistance)
//   SHORT a bare wire across part of the circuit is ignored
//   SEQ   sequential reasoning: a change only affects bulbs the current reaches after the change point
//         (applies to "what changes" items; bulbs upstream of the change are predicted unchanged)
// All facets off = standard physics (ideal battery, identical ohmic bulbs).

export const FACETS = ["CC", "USE", "EQ", "SHORT", "SEQ"];
export const CONSUME = 1 / 3; // fraction of current a bulb "uses up" under USE (sensitivity tested in scripts/)

export function parse(src) {
  let i = 0;
  const s = src.replace(/\s+/g, "");
  function node() {
    const ch = s[i];
    if ((ch === "s" || ch === "p") && s[i + 1] === "(") {
      i += 2;
      const c = [node()];
      while (s[i] === ",") { i++; c.push(node()); }
      if (s[i] !== ")") throw new Error(`expected ) at ${i} in ${src}`);
      i++;
      return { t: ch, c };
    }
    if (ch === "w") { i++; return { t: "w" }; }
    if (/[A-Z]/.test(ch)) { i++; return { t: "b", id: ch }; }
    throw new Error(`bad char ${ch} at ${i} in ${src}`);
  }
  const n = node();
  if (i !== s.length) throw new Error(`trailing input in ${src}`);
  return n;
}

export function bulbs(n, out = []) {
  if (n.t === "b") out.push(n.id);
  else if (n.c) n.c.forEach(c => bulbs(c, out));
  return out;
}

export function resistance(n) {
  if (n.t === "b") return 1;
  if (n.t === "w") return 0;
  if (n.t === "s") return n.c.reduce((a, c) => a + resistance(c), 0);
  const rs = n.c.map(resistance);
  if (rs.some(r => r === 0)) return 0;
  return 1 / rs.reduce((a, r) => a + 1 / r, 0);
}

// The circuit as the learner perceives it: under SHORT, bare-wire branches of a
// parallel group are dropped (a wire "next to" a bulb changes nothing for them).
export function perceive(n, facets) {
  if (!facets.SHORT || !n.c) return n;
  let c = n.c.map(x => perceive(x, facets));
  if (n.t === "p") {
    const keep = c.filter(x => x.t !== "w");
    if (keep.length) c = keep;
    if (c.length === 1) return c[0];
  }
  return { ...n, c, orig: n };
}

// Run a model: returns { I: {bulbId: current}, total, node: Map(node -> {in, out}) }.
// Current through a bulb is what the learner would call its brightness driver;
// brightness = I^2 (R = 1), so orderings of I and of brightness agree.
export function solve(src, facets = {}, V = 1) {
  const real = typeof src === "string" ? parse(src) : src;
  const tree = perceive(real, facets);
  const R = resistance(tree);
  const total = facets.CC ? 1 : (R === 0 ? Infinity : V / R);
  const I = {}, flowOf = new Map();
  for (const id of bulbs(real)) I[id] = 0;
  function flow(n, Iin) {
    let out;
    if (n.t === "b") { I[n.id] = Iin; out = facets.USE ? Iin * (1 - (facets.k ?? CONSUME)) : Iin; }
    else if (n.t === "w") out = Iin;
    else if (n.t === "s") { out = Iin; for (const c of n.c) out = flow(c, out); }
    else {
      let share;
      if (facets.EQ) share = n.c.map(() => 1 / n.c.length);
      else {
        const rs = n.c.map(resistance);
        const zeros = rs.filter(r => r === 0).length;
        if (zeros) share = rs.map(r => (r === 0 ? 1 / zeros : 0));
        else { const g = rs.map(r => 1 / r), G = g.reduce((a, b) => a + b, 0); share = g.map(x => x / G); }
      }
      out = 0;
      n.c.forEach((c, k) => { out += flow(c, Iin * share[k]); });
    }
    flowOf.set(n, { in: Iin, out });
    return out;
  }
  const ret = flow(tree, total);
  // flows keyed by the real (drawn) nodes; nodes the learner ignores get no entry
  const flowReal = new Map();
  for (const [n, f] of flowOf) flowReal.set(n.orig || n, f);
  return { I, total, ret, tree, real, flowOf, flowReal };
}

const EPS = 1e-9;
export function cmp(a, b) {
  if (Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b))) return 0;
  return a > b ? 1 : -1;
}

// Items -------------------------------------------------------------------
// cmp : one circuit, compare bulb x with bulb y            -> "x" | "same" | "y"
// cmp2: two circuits, compare x (circuit 1) with y (circuit 2) -> "x" | "same" | "y"
// chg : circuit changes from -> to, what happens to bulb x -> "brighter" | "same" | "dimmer" | "off"
export function options(item) {
  if (item.type === "chg") return ["brighter", "same", "dimmer", "off"];
  return ["x", "same", "y"];
}

export function predict(item, facets) {
  if (item.type === "cmp") {
    const r = solve(item.c, facets);
    return ["y", "same", "x"][cmp(r.I[item.x], r.I[item.y]) + 1];
  }
  if (item.type === "cmp2") {
    const a = solve(item.c, facets), b = solve(item.c2, facets);
    return ["y", "same", "x"][cmp(a.I[item.x], b.I[item.y]) + 1];
  }
  const a = solve(item.from, facets).I[item.x], b = solve(item.to, facets).I[item.x];
  if (facets.SEQ && item.up?.includes(item.x) && cmp(a, 0) !== 0) return "same";
  if (cmp(b, 0) === 0 && cmp(a, 0) !== 0) return "off";
  return ["dimmer", "same", "brighter"][cmp(b, a) + 1];
}

export function stateFacets(k) { // k in 0..31 -> facet object
  const f = {};
  FACETS.forEach((name, j) => { f[name] = !!(k >> j & 1); });
  return f;
}
export const STATES = Array.from({ length: 1 << FACETS.length }, (_, k) => stateFacets(k));
export function stateName(f) {
  const on = FACETS.filter(n => f[n]);
  return on.length ? on.join("+") : "physics";
}
