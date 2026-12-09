// Draw a series-parallel circuit as SVG and animate it under any of the 32 models.
// Moving dots = charge. Real physics: dot spacing is constant (charge density does not change) and
// speed is proportional to current. Ghost models thin the dots out instead, to show the learner's idea
// that current is a substance that can run low. Bulb glow = brightness (I^2).
import { parse, solve } from "./circuit.js";

const NS = "http://www.w3.org/2000/svg";
const LEAF_W = 84, LEAF_H = 64, RAIL = 22, GAP = 10, M = 26;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

function measure(n) {
  if (n.t === "b" || n.t === "w") { n.w = LEAF_W; n.h = LEAF_H; return; }
  n.c.forEach(measure);
  if (n.t === "s") { n.w = n.c.reduce((a, c) => a + c.w, 0); n.h = Math.max(...n.c.map(c => c.h)); }
  else { n.w = Math.max(...n.c.map(c => c.w)) + 2 * RAIL; n.h = n.c.reduce((a, c) => a + c.h, 0) + GAP * (n.c.length - 1); }
}

// place: sets n.x, n.y (top-left); terminals at (n.x, n.y + n.h/2) and (n.x + n.w, same)
function place(n, x, y, segs, leaves) {
  n.x = x; n.y = y; const cy = y + n.h / 2;
  if (n.t === "b" || n.t === "w") { leaves.push(n); return; }
  if (n.t === "s") {
    let cx = x;
    for (const c of n.c) { place(c, cx, cy - c.h / 2, segs, leaves); cx += c.w; }
    return;
  }
  let yy = y; const inner = n.w - 2 * RAIL;
  const L = x, Rr = x + n.w;
  for (const c of n.c) {
    const cx = x + RAIL + (inner - c.w) / 2;
    place(c, cx, yy, segs, leaves);
    const my = yy + c.h / 2;
    segs.push({ pts: [[L, my], [cx, my]], cur: F => fin(F, c) });
    segs.push({ pts: [[cx + c.w, my], [Rr, my]], cur: F => fout(F, c) });
    yy += c.h + GAP;
  }
  // rails: the terminal sits at cy; split each rail into pieces between child mid-lines
  const mids = n.c.map(c => c.y + c.h / 2);
  const above = mids.map((m, k) => [m, k]).filter(([m]) => m < cy - 1e-6).sort((a, b) => b[0] - a[0]);
  const below = mids.map((m, k) => [m, k]).filter(([m]) => m > cy + 1e-6).sort((a, b) => a[0] - b[0]);
  for (const side of [above, below]) {
    let prev = cy;
    side.forEach(([m], j) => {
      const far = side.slice(j).map(([, k]) => n.c[k]);
      segs.push({ pts: [[L, prev], [L, m]], cur: F => far.reduce((a, c) => a + fin(F, c), 0) });
      segs.push({ pts: [[Rr, m], [Rr, prev]], cur: F => far.reduce((a, c) => a + fout(F, c), 0) });
      prev = m;
    });
  }
}
const fin = (F, n) => (F.get(n) ? F.get(n).in : 0);
const fout = (F, n) => (F.get(n) ? F.get(n).out : 0);

export function layout(src) {
  const tree = typeof src === "string" ? parse(src) : src;
  measure(tree);
  const segs = [], leaves = [];
  const bx = M + 34;
  place(tree, bx, M, segs, leaves);
  const cy = M + tree.h / 2, x0 = M, xR = bx + tree.w + 34, bot = M + tree.h + 38;
  const mid = (x0 + xR) / 2;
  // battery on the bottom wire, + plate on the left: current leaves + going left
  segs.push({ pts: [[mid - 9, bot], [x0, bot], [x0, cy], [bx, cy]], cur: (F, r) => r.total, outer: true });
  segs.push({ pts: [[bx + tree.w, cy], [xR, cy], [xR, bot], [mid + 9, bot]], cur: (F, r) => r.ret, outer: true });
  for (const n of leaves) {
    const y = n.y + n.h / 2;
    if (n.t === "w") segs.push({ pts: [[n.x, y], [n.x + n.w, y]], cur: F => fin(F, n), wire: n });
    else {
      segs.push({ pts: [[n.x, y], [n.x + n.w / 2 - 15, y]], cur: F => fin(F, n) });
      segs.push({ pts: [[n.x + n.w / 2 + 15, y], [n.x + n.w, y]], cur: F => fout(F, n) });
    }
  }
  return { tree, segs, leaves, W: xR + M, H: bot + M, battery: [mid, bot] };
}

function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
function at(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], l = Math.hypot(bx - ax, by - ay);
    if (d <= l) return [ax + (bx - ax) * d / l, ay + (by - ay) * d / l];
    d -= l;
  }
  return pts[pts.length - 1];
}

// draw(container, src, opts) -> { set(facets), stop() }
// opts: { facets, animate, values, highlight:Set(ids|'w'), label, ghost }
export function draw(container, src, opts = {}) {
  const L = layout(src);
  const svg = el("svg", { viewBox: `0 0 ${L.W} ${L.H}`, class: "circuit" + (opts.ghost ? " ghost" : ""), role: "img" });
  svg.setAttribute("aria-label", opts.label || `circuit ${typeof src === "string" ? src : ""}`);
  container.innerHTML = ""; container.appendChild(svg);
  const gW = el("g", { class: "wires" }, svg), gD = el("g", { class: "dots" }, svg), gB = el("g", { class: "parts" }, svg);
  for (const s of L.segs) {
    s.len = polyLen(s.pts);
    s.path = el("polyline", { points: s.pts.map(p => p.join(",")).join(" "), class: s.wire ? "wire bare" + (opts.highlight?.has("w") ? " hl" : "") : "wire" }, gW);
    s.dots = [];
  }
  // battery
  const [bxm, by] = L.battery;
  el("rect", { x: bxm - 10, y: by - 16, width: 20, height: 32, fill: "var(--bg)" }, gB);
  el("line", { x1: bxm - 5, y1: by - 15, x2: bxm - 5, y2: by + 15, class: "plate long" }, gB);
  el("line", { x1: bxm + 5, y1: by - 8, x2: bxm + 5, y2: by + 8, class: "plate" }, gB);
  el("text", { x: bxm - 16, y: by - 18, class: "pol" }, gB).textContent = "+";
  const bulbs = {};
  for (const n of L.leaves) {
    if (n.t !== "b") continue;
    const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
    const g = el("g", { class: "bulb" + (opts.highlight?.has(n.id) ? " hl" : "") }, gB);
    const glow = el("circle", { cx, cy, r: 15, class: "glow" }, g);
    const body = el("circle", { cx, cy, r: 15, class: "glass" }, g);
    el("path", { d: `M${cx - 10},${cy - 10} L${cx + 10},${cy + 10} M${cx + 10},${cy - 10} L${cx - 10},${cy + 10}`, class: "fil" }, g);
    el("text", { x: cx, y: n.y + 9, class: "lbl" }, g).textContent = n.id;
    const val = el("text", { x: cx, y: n.y + n.h - 1, class: "val" }, g);
    bulbs[n.id] = { glow, body, val, n };
  }
  let res = null, raf = 0, t0 = performance.now();
  function set(facets) {
    res = solve(L.tree, facets || {});
    // sequential reasoning: bulbs upstream of a change keep the brightness they had before it
    if (opts.freeze) for (const [id, v] of Object.entries(opts.freeze)) res.I[id] = v;
    for (const s of L.segs) {
      s.I = Math.max(0, s.cur(res.flowReal, res));
      s.path.classList.toggle("ignored", !!s.wire && !res.flowReal.get(s.wire));
      const n = s.I > 1e-9 ? Math.max(1, Math.round(s.len * (opts.ghost ? Math.min(s.I, 3) : 1) / 24)) : 0;
      while (s.dots.length < n) s.dots.push(el("circle", { r: 2.6, class: "dot" }, gD));
      while (s.dots.length > n) s.dots.pop().remove();
    }
    for (const [id, b] of Object.entries(bulbs)) {
      if (opts.neutral) continue; // question figures must not give the answer away
      const I = res.I[id], br = Math.min(I * I, 2.25);
      b.glow.setAttribute("r", (15 + 22 * Math.sqrt(br)).toFixed(1));
      b.glow.style.opacity = (Math.min(1, Math.sqrt(br)) * 0.95).toFixed(3);
      b.body.style.fill = `color-mix(in srgb, #ffd43b ${Math.round(Math.min(1, Math.sqrt(br)) * 100)}%, #e5e8eb)`;
      b.val.textContent = opts.values ? `${(br).toFixed(2)}×` : "";
    }
    if (!opts.animate) frame(performance.now());
    return res;
  }
  function frame(now) {
    const t = (now - t0) / 1000;
    for (const s of L.segs) {
      if (!s.dots.length) continue;
      const sp = s.len / s.dots.length, off = (t * (opts.ghost ? 45 : 45 * Math.min(s.I, 3))) % sp;
      s.dots.forEach((d, k) => { const [x, y] = at(s.pts, (off + k * sp) % s.len); d.setAttribute("cx", x.toFixed(1)); d.setAttribute("cy", y.toFixed(1)); });
    }
    if (opts.animate) raf = requestAnimationFrame(frame);
  }
  set(opts.facets);
  if (opts.animate) raf = requestAnimationFrame(frame);
  else gD.style.display = opts.dots ? "" : "none";
  return { set, stop: () => cancelAnimationFrame(raf), svg, get res() { return res; } };
}
