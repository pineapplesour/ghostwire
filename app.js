import { FACETS, STATES, predict, parse, bulbs, options, solve } from "./src/circuit.js";
import { ITEMS, BOOK, byId, optionLabel } from "./src/items.js";
import { uniform, update, nextItem, marginals, mapState, mapClass, SLIP, TABLE, likelihood, fit } from "./src/diagnose.js";
import { draw } from "./src/render.js";
import { FACET_TEXT } from "./src/text.js";

const $ = s => document.querySelector(s);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const pct = x => `${Math.round(x * 100)}%`;
const live = { home: [], diagnose: [], lab: [], evidence: [] };
let page = "home";
const MAXQ = 8, MINQ = 5;

// ---------- routing ----------
function go(p) {
  if (!live[p]) p = "home";
  for (const c of live[page] || []) c.stop();
  page = p;
  document.querySelectorAll(".page").forEach(s => { s.hidden = s.id !== p; });
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.go === p));
  if (location.hash.slice(1) !== p) history.replaceState(null, "", "#" + p);
  window.scrollTo(0, 0);
  ({ home: showHome, diagnose: showDiagnose, lab: showLab, evidence: showEvidence })[p]();
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-go]");
  if (a) { e.preventDefault(); go(a.dataset.go); }
});
window.addEventListener("hashchange", () => go(location.hash.slice(1)));

function track(p, c) { live[p].push(c); return c; }
function clear(p) { for (const c of live[p]) c.stop(); live[p] = []; }

// ---------- shared figure ----------
function addedParts(from, to) {
  const a = new Set(bulbs(parse(from))), hl = new Set(bulbs(parse(to)).filter(x => !a.has(x)));
  if ((to.match(/w/g) || []).length > (from.match(/w/g) || []).length) hl.add("w");
  return hl;
}
function figure(box, item, facets, opts = {}) {
  box.innerHTML = ""; const out = [];
  const pairs = item.type === "cmp" ? [[item.c, null]] :
    item.type === "cmp2" ? [[item.c, "Circuit 1"], [item.c2, "Circuit 2"]] :
      [[item.from, "Before"], [item.to, "After"]];
  box.classList.toggle("two", pairs.length > 1 && !opts.stack);
  for (const [src, cap] of pairs) {
    const cell = h("div");
    const holder = h("div"); cell.appendChild(holder);
    if (cap) cell.appendChild(h("div", "figcap", cap));
    box.appendChild(cell);
    const hl = item.type === "chg" && cap === "After" ? addedParts(item.from, item.to) : new Set();
    const freeze = item.type === "chg" && cap === "After" && facets.SEQ && item.up ? Object.fromEntries(item.up.map(id => [id, solve(item.from, facets).I[id]])) : null;
    out.push(draw(holder, src, { facets, animate: !!opts.animate, ghost: !!opts.ghost, highlight: hl, values: opts.values, neutral: !!opts.neutral, freeze }));
  }
  return out;
}
const pretty = f => { const on = FACETS.filter(n => f[n]); return on.length ? on.map(n => FACET_TEXT[n].name).join(" + ") : "Standard physics"; };

// ---------- home ----------
const HOME_C = "p(s(A,B),s(C,p(D,w)))";
let homeDone = false;
function showHome() {
  clear("home");
  const box = $("#homeMinds"); box.innerHTML = "";
  const minds = [
    [{}, "Real physics", "Equal bulbs in each row. The bare wire takes D's current, so D is dark."],
    [{ USE: true }, FACET_TEXT.USE.name, "A is brighter than B, and fewer dots return to the battery."],
    [{ EQ: true }, FACET_TEXT.EQ.name, "Both branches get the same current, so A, B and C all match."],
    [{ SHORT: true }, FACET_TEXT.SHORT.name, "D stays lit: the bare wire is ignored."],
  ];
  for (const [f, name, note] of minds) {
    const m = h("div", "mind" + (Object.keys(f).length ? "" : " real"));
    m.appendChild(h("h4", null, name)); m.appendChild(h("p", null, note));
    const holder = h("div"); m.appendChild(holder); box.appendChild(m);
    track("home", draw(holder, HOME_C, { facets: f, animate: true, ghost: !!Object.keys(f).length }));
  }
  if (!homeDone) { homeDone = true; loadResults().then(r => { if (!r) return; const c = r.conds.find(c => c.name === "noisy"); $("#kAdaptive").textContent = pct(c.policies.adaptive.exact8); $("#kBook").textContent = pct(c.policies.book.exact8); $("#kScore").textContent = pct(r.scoreOnly.exact); $("#kBest").textContent = pct(c.policies.bestfixed.exact8); }); }
}

// ---------- diagnosis ----------
let D;
function resetDiagnosis() {
  D = { post: uniform(), asked: new Set(), hist: [], cur: null, ans: null, conf: "unsure", phase: "q", revealed: false };
}
function showDiagnose() {
  if (!D) resetDiagnosis();
  if (D.phase === "q") { $("#qView").hidden = false; $("#rView").hidden = true; ask(); }
}
function facetGain(post, item, j) {
  // expected information about one facet from this item
  const H = p => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));
  const m = marginals(post)[FACETS[j]]; let e = 0;
  for (const a of options(item)) {
    const L = likelihood(item, a, SLIP.unsure); let pa = 0, pf = 0;
    post.forEach((p, k) => { pa += p * L[k]; if ((k >> j) & 1) pf += p * L[k]; });
    if (pa > 0) e += pa * H(pf / pa);
  }
  return H(m) - e;
}
function thinking(item) {
  const mg = marginals(D.post), body = $("#thinkBody"); body.innerHTML = "";
  body.appendChild(h("div", "why", "Chance that you are using each idea, given your answers so far:"));
  for (const f of FACETS) {
    const r = h("div", "fbar", `<span>${FACET_TEXT[f].name}</span><span class="tr"><i style="width:${pct(mg[f])}"></i></span><b>${pct(mg[f])}</b>`);
    body.appendChild(r);
  }
  if (item) {
    const g = FACETS.map((f, j) => [f, facetGain(D.post, item, j)]).filter(x => x[1] > 0.02).sort((a, b) => b[1] - a[1]);
    body.appendChild(h("div", "why", g.length
      ? `Why this question: out of ${ITEMS.length} circuits, this one is expected to tell me the most right now. It mainly tests <b>${g.slice(0, 2).map(x => FACET_TEXT[x[0]].name).join("</b> and <b>")}</b>.`
      : "Why this question: it checks your general reasoning."));
  }
}
function renderQuestion(item, figBox, optBox, textEl, onPick) {
  textEl.textContent = item.text;
  figure(figBox, item, {}, { neutral: true });
  optBox.innerHTML = "";
  for (const o of options(item)) {
    const b = h("button", "opt", optionLabel(item, o)); b.dataset.v = o;
    b.onclick = () => { optBox.querySelectorAll(".opt").forEach(x => x.classList.toggle("on", x === b)); onPick(o); };
    optBox.appendChild(b);
  }
}
function ask() {
  const n = D.hist.length;
  const nxt = nextItem(D.post, D.asked);
  D.cur = nxt.item; D.ans = null;
  $("#qNum").textContent = `Question ${n + 1} of up to ${MAXQ}`;
  $("#progBar").style.width = pct(n / MAXQ);
  renderQuestion(D.cur, $("#qFig"), $("#qOpts"), $("#qText"), v => { D.ans = v; $("#qNext").disabled = false; });
  $("#qNext").disabled = true;
  thinking(D.cur);
}
$("#qConf").onclick = e => { const b = e.target.closest("button"); if (!b) return; D.conf = b.dataset.v; $("#qConf").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); };
$("#qNext").onclick = () => {
  if (!D.ans) return;
  const before = D.post;
  D.post = update(D.post, D.cur, D.ans, SLIP[D.conf]);
  D.asked.add(D.cur.id); D.hist.push({ id: D.cur.id, ans: D.ans, conf: D.conf, right: D.ans === TABLE[D.cur.id][0] });
  const n = D.hist.length, top = mapClass(D.post).p;
  if (n >= MAXQ || (n >= MINQ && top >= 0.9) || !nextItem(D.post, D.asked)) finish();
  else ask();
};

function finish() {
  D.phase = "r"; D.final = D.post.slice();
  $("#qView").hidden = true; $("#rView").hidden = false; window.scrollTo({ top: 0, behavior: "instant" });
  const m = mapState(D.post), f = STATES[m], mg = marginals(D.post);
  // sequential reasoning cannot show up for someone who thinks the battery gives a fixed current
  const hidden = x => x === "SEQ" && mg.CC > 0.5;
  const held = FACETS.filter(x => mg[x] > 0.5 && !hidden(x));
  $("#rHead").textContent = held.length ? `You seem to reason with: ${held.map(x => FACET_TEXT[x].name).join(" + ")}` : "Your answers fit standard circuit physics.";
  const score = D.hist.filter(x => x.right).length;
  $("#rLead").textContent = `${D.hist.length} questions, ${score} answered like a physics textbook. Best-fitting combination: ${held.length ? held.map(x => FACET_TEXT[x].name).join(" + ") : "standard physics"} (${pct(mapClass(D.post).p)} of Ghostwire's belief). The cards below show the chance you hold each idea at all. A score alone would not show which ideas produced the misses.`;
  D.fit = fit(D.post, D.hist);
  if (!D.fit.ok) {
    $("#rHead").textContent = "None of my 32 models explains your answers well.";
    $("#rLead").textContent = `${D.fit.miss} of your ${D.fit.n} answers disagree even with the closest model. That can mean guessing, or an idea Ghostwire does not model yet (a teacher should talk it through with you). The closest model is shown below.`;
  }
  const fb = $("#rFacets"); fb.innerHTML = "";
  for (const x of FACETS) {
    const c = hidden(x)
      ? h("div", "fc", `<div class="pct">?</div><h4>${FACET_TEXT[x].name}</h4><p>Can't tell: if the battery gives a fixed current, this idea makes no visible difference.</p>`)
      : h("div", "fc" + (mg[x] > 0.5 ? " held" : ""), `<div class="pct">${pct(mg[x])}</div><h4>${FACET_TEXT[x].name}</h4><p>${FACET_TEXT[x].belief}</p>`);
    fb.appendChild(c);
  }
  // conflict: focus on the strongest held idea; otherwise show a common wrong model
  D.focus = held.sort((a, b) => mg[b] - mg[a])[0] || null;
  D.ghost = D.focus ? f : { USE: true };
  const j = D.focus ? FACETS.indexOf(D.focus) : 1;
  const phys = k => TABLE[k][0];
  const cand = ITEMS.filter(it => !D.asked.has(it.id)).map(it => {
    const g = predict(it, D.ghost), wrong = g !== phys(it.id);
    const flip = { ...D.ghost, [FACETS[j]]: !D.ghost[FACETS[j]] };
    const because = predict(it, flip) !== g;
    const wire = /w/.test((it.c || "") + (it.c2 || "") + (it.to || "")) && D.focus !== "SHORT";
    return { it, score: (wrong ? 2 : 0) + (because ? 1 : 0) - (wire ? 0.5 : 0) - (it.type === "cmp2" ? 0.2 : 0) - (parse(it.c || it.to).c?.length || 1) * 0.01 };
  }).sort((a, b) => b.score - a.score);
  D.conflict = cand[0].it;
  $("#conflict").hidden = false; $("#cReveal").hidden = true; $("#transfer").hidden = true; $("#report").hidden = true;
  clear("diagnose");
  renderQuestion(D.conflict, $("#cFig"), $("#cOpts"), $("#cText"), v => reveal(v));
  $("#cText").textContent = "Before you look: " + D.conflict.text;
}
function reveal(v) {
  if (D.revealed) return; D.revealed = true;
  const it = D.conflict, right = TABLE[it.id][0];
  D.post = update(D.post, it, v, SLIP.unsure); D.asked.add(it.id);
  D.hist.push({ id: it.id, ans: v, conf: "unsure", right: v === right, conflict: true });
  $("#cOpts").querySelectorAll(".opt").forEach(b => { b.disabled = true; if (b.dataset.v === right) b.classList.add("right"); else if (b.dataset.v === v) b.classList.add("wrong"); });
  $("#cReveal").hidden = false;
  clear("diagnose");
  const g = $("#cGhost"), r = $("#cReal"); g.innerHTML = ""; r.innerHTML = "";
  for (const [box, f, ghost] of [[g, D.ghost, true], [r, {}, false]]) {
    const holder = h("div", "qfig"); box.appendChild(holder);
    figure(holder, it, f, { animate: true, ghost, stack: true, values: true }).forEach(c => track("diagnose", c));
    box.appendChild(h("div", "vs-sub", `Predicts: ${optionLabel(it, predict(it, f))}`));
  }
  const F = FACET_TEXT[D.focus || "USE"];
  $("#cExplain").innerHTML = (D.focus ? "" : `<p><b>Your answers fit standard physics.</b> On the left is one of the most common wrong models, so you can see what many other learners expect.</p>`) +
    `<h4>${F.name}</h4><p><b>The idea:</b> ${F.belief}</p><p><b>What really happens:</b> ${F.reality}</p><p><b>A picture that works better:</b> ${F.bridge}</p>`;
}
$("#cGo").onclick = () => {
  D.focusBefore = marginals(D.post)[D.focus || "USE"];
  // two unseen circuits where the diagnosed model and physics give different answers
  const wire = it => /w/.test((it.c || "") + (it.c2 || "") + (it.to || "") + (it.from || ""));
  D.tItems = ITEMS.filter(it => !D.asked.has(it.id) && predict(it, D.ghost) !== TABLE[it.id][0])
    .sort((a, b) => (wire(a) && D.focus !== "SHORT") - (wire(b) && D.focus !== "SHORT")).slice(0, 2);
  if (!D.tItems.length) { report(); return; }
  D.tk = 0; $("#transfer").hidden = false; askTransfer();
  $("#transfer").scrollIntoView({ behavior: "smooth" });
};
function askTransfer() {
  const it = D.tItems[D.tk]; D.tAns = null; $("#tNext").disabled = true;
  renderQuestion(it, $("#tFig"), $("#tOpts"), $("#tText"), v => { D.tAns = v; $("#tNext").disabled = false; });
  $("#tText").textContent = `New circuit ${D.tk + 1} of ${D.tItems.length}: ${it.text}`;
}
$("#tNext").onclick = () => {
  const it = D.tItems[D.tk];
  D.post = update(D.post, it, D.tAns, SLIP.unsure); D.asked.add(it.id);
  D.hist.push({ id: it.id, ans: D.tAns, right: D.tAns === TABLE[it.id][0], ghost: D.tAns === predict(it, D.ghost), transfer: true });
  D.tk++;
  if (D.tk < D.tItems.length) askTransfer(); else report();
};
function report() {
  $("#transfer").hidden = true; $("#report").hidden = false;
  const name = D.focus ? FACET_TEXT[D.focus].name : FACET_TEXT.USE.name;
  const tr = D.hist.filter(x => x.transfer), ok = tr.filter(x => x.right).length, old = tr.filter(x => x.ghost).length;
  $("#repHead").textContent = !tr.length ? "Summary" : !D.focus ? `Your physics held up on ${tr.length} new circuits.` :
    ok === tr.length ? `On ${tr.length} new circuits you answered like physics, not like "${name}".` :
      old === tr.length ? `"${name}" still shows up on new circuits.` : `Mixed: physics on ${ok}, "${name}" on ${old} of ${tr.length} new circuits.`;
  const diag = D.hist.filter(x => !x.transfer && !x.conflict);
  const rows = [
    ["Diagnosis questions answered like physics", `${diag.filter(x => x.right).length} of ${diag.length}`],
    ...(D.focus ? [[`Probability of "${name}" after the diagnosis`, pct(marginals(D.final)[D.focus])]] : []),
    [`New circuits (after watching): answered like physics`, `${ok} of ${tr.length}`],
    [`New circuits: answered like "${name}"`, `${old} of ${tr.length}`],
  ];
  $("#repBody").innerHTML = rows.map(([a, b]) => `<div class="rep-row"><span>${a}</span><b>${b}</b></div>`).join("") +
    `<p class="fine">The new circuits are judged on their own, so this is what you did right after watching, not proof of lasting learning. Ideas like these often come back later, so a teacher should check again a week from now.</p>`;
  $("#report").scrollIntoView({ behavior: "smooth" });
}
$("#copyBtn").onclick = () => {
  const mg = marginals(D.post);
  const t = [`Ghostwire summary (${new Date().toISOString().slice(0, 10)})`,
    ...FACETS.map(f => `${FACET_TEXT[f].name}: ${pct(marginals(D.final)[f])} after diagnosis, ${pct(mg[f])} at the end`),
    D.fit && !D.fit.ok ? `Fit warning: ${D.fit.miss} of ${D.fit.n} diagnosis answers disagree with the closest model.` : `Fit: closest model disagrees with ${D.fit ? D.fit.miss : 0} answer(s).`,
    `Answers: ${D.hist.map(x => `${x.id}=${x.ans}${x.right ? "" : "*"}`).join(", ")}  (* = differs from physics)`].join("\n");
  navigator.clipboard?.writeText(t); $("#copyBtn").textContent = "Copied";
};
$("#againBtn").onclick = () => { resetDiagnosis(); showDiagnose(); window.scrollTo(0, 0); };

// ---------- lab ----------
const prettyC = s => s.replace(/s\(/g, "row(").replace(/p\(/g, "fork(").replace(/\bw\b/g, "wire");
const LAB_CIRCUITS = [HOME_C, ...new Set(ITEMS.flatMap(i => [i.c, i.c2, i.from, i.to]).filter(Boolean).filter(c => c.length > 1))];
let L = null;
function showLab() {
  if (!L) {
    L = { f: { USE: true }, c: HOME_C, vals: false };
    const tg = $("#labToggles");
    for (const f of FACETS) {
      const lab = h("label", "tg", `<input type="checkbox" ${L.f[f] ? "checked" : ""} data-f="${f}"><span class="sw"></span><span><b>${FACET_TEXT[f].name}</b><span class="d">${FACET_TEXT[f].belief}</span></span>`);
      lab.querySelector("input").onchange = e => { L.f[f] = e.target.checked; labDraw(); };
      tg.appendChild(lab);
    }
    const ch = $("#labCircuits");
    LAB_CIRCUITS.forEach((c, k) => { const b = h("button", "chip" + (c === L.c ? " on" : ""), `${k + 1}`); b.title = prettyC(c); b.onclick = () => { L.c = c; ch.querySelectorAll(".chip").forEach(x => x.classList.toggle("on", x === b)); labDraw(); }; ch.appendChild(b); });
    $("#labVals").onchange = e => { L.vals = e.target.checked; labDraw(); };
    const au = $("#audit");
    STATES.map((f, k) => ({ f, k, s: BOOK.filter(id => TABLE[id][k] === TABLE[id][0]).length })).sort((a, b) => b.s - a.s).forEach(({ f, s }) => {
      au.appendChild(h("div", "au" + (s === 7 ? " seven" : ""), `<b>${s}/8</b>${pretty(f)}`));
    });
  }
  labDraw();
}
function labDraw() {
  clear("lab");
  track("lab", draw($("#labGhost"), L.c, { facets: L.f, animate: true, ghost: true, values: L.vals }));
  track("lab", draw($("#labReal"), L.c, { facets: {}, animate: true, values: L.vals }));
  $("#labGhostH").textContent = "This mind: " + pretty(L.f);
  const k = STATES.findIndex(s => FACETS.every(f => !!s[f] === !!L.f[f]));
  const book = BOOK.filter(id => TABLE[id][k] === TABLE[id][0]).length, bank = ITEMS.filter(i => TABLE[i.id][k] === TABLE[i.id][0]).length;
  $("#labNote").textContent = `This mind would score ${book}/8 on the fixed quiz and ${bank}/${ITEMS.length} on the whole question bank. Circuit: ${prettyC(L.c)}.`;
}

// ---------- evidence ----------
let R = null;
async function loadResults() { if (!R) { try { R = await (await fetch("data/results.json")).json(); } catch { R = null; } } return R; }
const COL = { adaptive: "#3182f6", random: "#b0b8c1", book: "#fe9800", bestfixed: "#03b26c" };
const NAME = { adaptive: "Ghostwire (adaptive)", random: "Random questions", book: "Textbook-style quiz", bestfixed: "Best fixed 8 (optimised once)" };
function svg(w, hgt, inner) { return `<svg viewBox="0 0 ${w} ${hgt}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`; }
async function showEvidence() {
  const r = await loadResults(); if (!r || $("#curve").dataset.done) return; $("#curve").dataset.done = 1;
  const c = r.conds.find(x => x.name === "noisy");
  { // curve
    const W = 760, H = 300, l = 48, b = 40, t = 14, rr = 170, X = k => l + (k - 1) / 11 * (W - l - rr), Y = v => t + (1 - v) * (H - t - b);
    let s = "";
    for (let v = 0; v <= 1.001; v += 0.25) s += `<line class="ax" x1="${l}" x2="${W - rr}" y1="${Y(v)}" y2="${Y(v)}"/><text class="axl" x="${l - 8}" y="${Y(v) + 4}" text-anchor="end">${v * 100}%</text>`;
    for (let k = 1; k <= 12; k++) s += `<text class="axl" x="${X(k)}" y="${H - b + 18}" text-anchor="middle">${k}</text>`;
    s += `<text class="axl" x="${(l + W - rr) / 2}" y="${H - 4}" text-anchor="middle">questions asked</text>`;
    s += `<line x1="${X(1)}" x2="${W - rr}" y1="${Y(1 / r.classes)}" y2="${Y(1 / r.classes)}" stroke="#d1d6db" stroke-dasharray="4 4"/><text class="axl" x="${W - rr + 6}" y="${Y(1 / r.classes) + 4}">chance (1 in ${r.classes})</text>`;
    for (const p of ["random", "adaptive", "book", "bestfixed"]) {
      const a = c.policies[p].exact;
      s += `<polyline fill="none" stroke="${COL[p]}" stroke-width="3" points="${a.map((v, k) => `${X(k + 1)},${Y(v)}`).join(" ")}"/>`;
      a.forEach((v, k) => { s += `<circle cx="${X(k + 1)}" cy="${Y(v)}" r="3.2" fill="${COL[p]}"/>`; });
      s += `<text class="cl" x="${X(a.length) + 8}" y="${Y(a[a.length - 1]) + (p === "book" ? 16 : p === "bestfixed" ? -6 : 4)}" fill="${COL[p]}">${NAME[p].split(" (")[0]} ${pct(a[a.length - 1])}</text>`;
    }
    $("#curve").innerHTML = svg(W, H, s);
  }
  { // bars
    const W = 760, rowH = 58, l = 200, rr = 40, H = r.conds.length * rowH * 1 + 40, X = v => l + v * (W - l - rr);
    let s = "";
    for (let v = 0; v <= 1.001; v += 0.25) s += `<line class="ax" x1="${X(v)}" x2="${X(v)}" y1="0" y2="${H - 26}"/><text class="axl" x="${X(v)}" y="${H - 8}" text-anchor="middle">${v * 100}%</text>`;
    r.conds.forEach((cd, i) => {
      const y0 = i * rowH + 6;
      s += `<text class="axl" x="${l - 10}" y="${y0 + 20}" text-anchor="end" style="font-weight:600;fill:#333d4b">${cd.name}</text>`;
      ["adaptive", "bestfixed", "book", "random"].forEach((p, j) => {
        const P = cd.policies[p], y = y0 + j * 12;
        s += `<rect x="${l}" y="${y}" width="${X(P.exact8) - l}" height="10" rx="3" fill="${COL[p]}"/>`;
        s += `<line x1="${X(P.exact8CI[0])}" x2="${X(P.exact8CI[1])}" y1="${y + 5}" y2="${y + 5}" stroke="#191f28" stroke-width="1.2"/>`;
        if (p === "adaptive") s += `<text class="axl" x="${X(P.exact8) + 6}" y="${y + 9}" style="font-weight:700;fill:#3182f6">${pct(P.exact8)}</text>`;
      });
    });
    $("#bars").innerHTML = svg(W, H, s) + `<p class="fine">${["adaptive", "bestfixed", "book", "random"].map(p => `<span style="color:${COL[p]};font-weight:700">■</span> ${NAME[p]}`).join(" &nbsp; ")}</p>`;
  }
  $("#calib").innerHTML = c.policies.adaptive.calibration8.filter(x => x.n > 30).map(x => `<div class="kv"><span>Ghostwire says ${x.bin} sure (${x.n} learners)</span><b>right ${pct(x.acc)}</b></div>`).join("");
  $("#scoreOnly").innerHTML = r.scoreOnly.byScore.sort((a, b) => b.score - a.score).map(x => `<div class="kv"><span>Score ${x.score}/8 · ${x.learners} learners</span><b>${x.modelsPresent} different models</b></div>`).join("") +
    `<div class="kv"><span>Best guess of the model from the score</span><b>right ${pct(r.scoreOnly.exact)}</b></div>`;
  $("#appSim").innerHTML = r.app.map(x => `<div class="kv"><span>${x.learners}</span><b>${x.exact == null ? "" : `right ${pct(x.exact)} · `}${x.meanQuestions} questions · flagged "no model fits" ${pct(x.flaggedNoFit)}</b></div>`).join("");
  $("#method").innerHTML = METHOD(r);
}
const METHOD = r => `
<h3>How it works</h3>
<ul>
<li><b>Five ideas, 32 minds.</b> Each idea is a misconception reported in physics education research: battery as a fixed-current source, current used up by bulbs, current splitting evenly at a fork, bare wires being ignored, and sequential reasoning (a change only affects what comes after it). Any combination gives 32 models, one of them standard physics. ${r.classes} of them can be told apart: for a learner who thinks the battery gives a fixed current, sequential reasoning never changes an answer, so those pairs count as one.</li>
<li><b>Every model is runnable.</b> One solver walks the circuit tree and switches each idea on or off. With all ideas off it is ordinary circuit analysis (ideal battery, identical bulbs, brightness = I²R). The same solver draws the "ghost" circuits.</li>
<li><b>Diagnosis.</b> A Bayesian posterior over the 32 models. An answer that matches a model's prediction has likelihood 1 - slip; any other answer shares the slip. Slip is 6%, 15% or 35% depending on whether the learner says Sure, Not sure or Guessing.</li>
<li><b>Choosing questions.</b> From a bank of ${r.items} circuits, the next question is the one with the largest expected information gain about the model. ${r.nonDiscriminating.length} of the ${r.items} questions get the same answer from all 32 models and are never picked.</li>
<li><b>Fit check.</b> If at least max(2, 30%) of the answers disagree with the closest model, Ghostwire says no model fits instead of forcing a label. In simulation this flags 6% of in-model learners with 15% slips, 85% of random responders and 84% of consistent learners with an unrelated answer key, but only 16% of learners whose one unmodelled idea shows up on a quarter of the circuits.</li>
<li><b>After diagnosis.</b> The learner predicts a new circuit where their model and physics disagree, then watches both run side by side, then tries two new circuits chosen to test the same idea.</li>
</ul>
<h3>What the numbers do and do not show</h3>
<ul>
<li>The simulated learners are built from the same 32 models the diagnosis assumes. That makes these results an upper bound for real students, whose ideas are messier. The "inconsistent" and "use-up" rows are partial checks of that gap.</li>
<li>The textbook-style quiz is my own choice of 8 typical items, not a published instrument; it separates only ${r.distinct.book} of the ${r.classes} classes even with no careless answers. Two of its items get the same answer from every model, so I also report a stronger version without them (${r.distinct.book2}) and the best fixed 8-question test the same information criterion can build (${r.distinct.bestFixed}). Most of the gain over the textbook quiz comes from asking discriminating questions; adapting to each learner adds the rest.</li>
<li>The 95% intervals cover only simulation sampling error, not the gap between these models and real students.</li>
<li>No real learners have used Ghostwire yet. The predict-and-watch step is based on the conceptual-change idea of making a learner's own prediction fail visibly; I have not measured whether it works here.</li>
</ul>
<h3>Next: testing with real students</h3>
<ul>
<li>Check the 32 models against real answer patterns: give the bank to a class and measure how many students pass the fit check. If many do not, the model set is missing ideas (confusing current with voltage is the next candidate).</li>
<li>Compare with a published circuits test such as DIRECT (Engelhardt &amp; Beichner, 2004) on the same students.</li>
<li>Pre/post and one-week delayed tests, with and without the predict-and-watch step, to see whether the change lasts.</li>
</ul>`;

go(location.hash.slice(1) || "home");
// test hook used by e2e/smoke.py
window.__gw = { get D() { return D; } };
