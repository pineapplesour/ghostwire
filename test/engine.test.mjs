import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, parse, resistance, STATES, predict, stateName } from "../src/circuit.js";
import { ITEMS, BOOK } from "../src/items.js";
import { TABLE, uniform, update, infoGain, nextItem, marginals, entropy } from "../src/diagnose.js";

const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-12, `${msg}: ${a} vs ${b}`);

test("parser and resistance", () => {
  assert.equal(resistance(parse("s(A,B)")), 2);
  close(resistance(parse("p(A,B)")), 0.5, "parallel");
  close(resistance(parse("s(A,p(B,C))")), 1.5, "mixed");
  assert.equal(resistance(parse("p(A,w)")), 0);
  assert.throws(() => parse("s(A,"));
});

test("physics matches hand-solved circuits (V = 1, R = 1)", () => {
  let r = solve("s(A,p(B,C))", {});
  close(r.I.A, 2 / 3, "A"); close(r.I.B, 1 / 3, "B"); close(r.I.C, 1 / 3, "C");
  r = solve("p(A,s(B,C))", {});
  close(r.I.A, 1, "A"); close(r.I.B, 0.5, "B");
  r = solve("s(A,p(B,w))", {});
  close(r.I.A, 1, "A shorted partner"); close(r.I.B, 0, "B shorted");
  r = solve("p(s(A,B),s(C,D,E))", {});
  close(r.I.A, 1 / 2, "A"); close(r.I.C, 1 / 3, "C");
});

test("physics conserves current; USE does not", () => {
  for (const c of ["s(A,B,C)", "s(A,p(B,s(C,D)))", "s(p(A,B),C)"]) {
    const r = solve(c, {}); close(r.ret, r.total, c);
    const u = solve(c, { USE: true }); assert.ok(u.ret < u.total, c);
  }
});

test("each misconception facet behaves as described", () => {
  close(solve("s(A,B)", { CC: true }).I.A, solve("A", { CC: true }).I.A, "CC: adding a series bulb changes nothing");
  assert.ok(solve("s(A,B)", { USE: true }).I.A > solve("s(A,B)", { USE: true }).I.B, "USE: first bulb brighter");
  close(solve("p(A,s(B,C))", { EQ: true }).I.A, solve("p(A,s(B,C))", { EQ: true }).I.B, "EQ: equal split");
  close(solve("s(A,p(B,w))", { SHORT: true }).I.B, solve("s(A,B)", { SHORT: true }).I.B, "SHORT: wire ignored");
  const tail = ITEMS.find(i => i.id === "tail");
  assert.equal(predict(tail, {}), "dimmer"); assert.equal(predict(tail, { SEQ: true }), "same", "SEQ: a change after A does not reach A");
});

test("the bank separates 24 classes of the 32 models; only constant-current + sequential pairs merge; the quiz separates far fewer", () => {
  const sig = ids => k => ids.map(id => TABLE[id][k]).join();
  assert.equal(new Set(STATES.map((_, k) => sig(ITEMS.map(i => i.id))(k))).size, 24);
  STATES.forEach((f, k) => { if (f.SEQ && !f.CC) assert.notEqual(sig(ITEMS.map(i => i.id))(k), sig(ITEMS.map(i => i.id))(k ^ 16)); });
  assert.ok(new Set(STATES.map((_, k) => sig(BOOK)(k))).size < 24);
});

test("physics answers every item correctly by definition; a USE learner still scores 7/8 on the quiz", () => {
  const useK = STATES.findIndex(f => stateName(f) === "USE");
  assert.equal(BOOK.filter(id => TABLE[id][useK] === TABLE[id][0]).length, 7);
});

test("posterior update and information gain", () => {
  let p = uniform();
  close(p.reduce((a, b) => a + b, 0), 1, "prior");
  const it = ITEMS.find(i => i.id === "s2");
  p = update(p, it, "x");
  close(p.reduce((a, b) => a + b, 0), 1, "posterior");
  assert.ok(marginals(p).USE > 0.9);
  const flat = ITEMS.find(i => new Set(TABLE[i.id]).size === 1);
  close(infoGain(uniform(), flat), 0, "an item every model answers alike carries no information");
  const n = nextItem(uniform(), new Set());
  assert.ok(n.gain > 0.8 && n.gain <= entropy(uniform()));
});

test("item text names the bulbs that exist in the circuit", () => {
  for (const it of ITEMS) {
    const ids = new Set([...(it.c || it.from) + (it.c2 || it.to || "")].filter(ch => /[A-Z]/.test(ch)));
    assert.ok(ids.has(it.x) && (!it.y || ids.has(it.y)), it.id);
    for (const f of STATES) assert.ok(predict(it, f), it.id);
  }
});
