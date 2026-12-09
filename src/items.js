// Item bank. Every circuit uses identical bulbs and one ideal battery.
// `text` is what the learner reads; predictions for all 32 models come from circuit.js.
// `book: true` marks the 8 items of the fixed "textbook-style" quiz used as the baseline.

export const ITEMS = [
  // compare, one circuit
  { id: "s2", type: "cmp", c: "s(A,B)", x: "A", y: "B", book: true, text: "Two bulbs in a row. Which is brighter?" },
  { id: "s3", type: "cmp", c: "s(A,B,C)", x: "A", y: "C", text: "Three bulbs in a row. Compare the first (A) and the last (C)." },
  { id: "p2", type: "cmp", c: "p(A,B)", x: "A", y: "B", book: true, text: "Two bulbs side by side. Which is brighter?" },
  { id: "p12", type: "cmp", c: "p(A,s(B,C))", x: "A", y: "B", text: "One branch has bulb A. The other branch has B and C in a row. Compare A and B." },
  { id: "sp", type: "cmp", c: "s(A,p(B,C))", x: "A", y: "B", book: true, text: "A comes first, then the current can go through B or C. Compare A and B." },
  { id: "ps", type: "cmp", c: "s(p(B,C),A)", x: "A", y: "B", text: "Current can go through B or C, then it all goes through A. Compare A and B." },
  { id: "spBC", type: "cmp", c: "s(A,p(B,C))", x: "B", y: "C", text: "A comes first, then B and C side by side. Compare B and C." },
  { id: "p23", type: "cmp", c: "p(s(A,B),s(C,D,E))", x: "A", y: "C", text: "One branch has two bulbs (A, B), the other has three (C, D, E). Compare A and C." },
  { id: "spn", type: "cmp", c: "s(A,p(B,s(C,D)))", x: "B", y: "C", text: "After A, one branch has B, the other has C and D. Compare B and C." },
  { id: "spw", type: "cmp", c: "s(A,p(B,w))", x: "A", y: "B", text: "A bare wire is connected across bulb B. Compare A and B." },
  { id: "s3w", type: "cmp", c: "s(A,p(B,w),C)", x: "A", y: "C", text: "Three bulbs in a row, with a bare wire across the middle one. Compare A and C." },
  { id: "p2s", type: "cmp", c: "s(p(A,B),C)", x: "A", y: "C", text: "A and B side by side, then C. Compare A and C." },
  // compare across two circuits
  { id: "x1s2", type: "cmp2", c: "A", c2: "s(B,C)", x: "A", y: "B", book: true, text: "Same battery. Left: one bulb A. Right: two bulbs B, C in a row. Compare A and B." },
  { id: "x1p2", type: "cmp2", c: "A", c2: "p(B,C)", x: "A", y: "B", text: "Same battery. Left: one bulb A. Right: two bulbs B, C side by side. Compare A and B." },
  { id: "x1sp", type: "cmp2", c: "A", c2: "s(B,p(C,D))", x: "A", y: "B", text: "Same battery. Left: one bulb A. Right: B, then C and D side by side. Compare A and B." },
  { id: "x1s3", type: "cmp2", c: "A", c2: "s(B,C,D)", x: "A", y: "D", text: "Same battery. Left: one bulb A. Right: three bulbs in a row. Compare A and the last bulb D." },
  // what changes
  { id: "addS", up: ["A"], type: "chg", from: "A", to: "s(A,B)", x: "A", book: true, text: "A second bulb B is added in a row after A. What happens to A?" },
  { id: "addS0", type: "chg", from: "A", to: "s(B,A)", x: "A", text: "A second bulb B is added in a row before A. What happens to A?" },
  { id: "addP", type: "chg", from: "A", to: "p(A,B)", x: "A", book: true, text: "A second bulb B is added side by side with A. What happens to A?" },
  { id: "addPB", up: ["A"], type: "chg", from: "s(A,B)", to: "s(A,p(B,C))", x: "A", text: "Bulb C is added side by side with B. What happens to A?" },
  { id: "addPB2", type: "chg", from: "s(A,B)", to: "s(A,p(B,C))", x: "B", text: "Bulb C is added side by side with B. What happens to B?" },
  { id: "shB", type: "chg", from: "s(A,B)", to: "s(A,p(B,w))", x: "B", book: true, text: "A bare wire is connected across bulb B. What happens to B?" },
  { id: "shA", up: ["A"], type: "chg", from: "s(A,B)", to: "s(A,p(B,w))", x: "A", text: "A bare wire is connected across bulb B. What happens to A?" },
  { id: "rmC", up: ["A"], type: "chg", from: "s(A,p(B,C))", to: "s(A,B)", x: "A", book: true, text: "Bulb C is unscrewed and removed. What happens to A?" },
  { id: "rmC2", type: "chg", from: "s(A,p(B,C))", to: "s(A,B)", x: "B", text: "Bulb C is unscrewed and removed. What happens to B?" },
  { id: "longer", type: "chg", from: "p(A,B)", to: "p(A,s(B,C))", x: "A", text: "Bulb C is added in a row with B (A's branch is unchanged). What happens to A?" },
  { id: "longerB", type: "chg", from: "p(A,B)", to: "p(A,s(B,C))", x: "B", text: "Bulb C is added in a row with B. What happens to B?" },
  { id: "rmP", type: "chg", from: "p(A,B)", to: "A", x: "A", text: "Bulb B is unscrewed and removed. What happens to A?" },
  { id: "shMid", type: "chg", from: "s(A,B,C)", to: "s(A,p(B,w),C)", x: "C", text: "A bare wire is connected across the middle bulb B. What happens to C?" },
  { id: "shPar", up: ["A"], type: "chg", from: "s(p(A,B),C)", to: "s(p(A,B),p(C,w))", x: "A", text: "A bare wire is connected across bulb C. What happens to A?" },
  { id: "addFront", type: "chg", from: "s(A,p(B,C))", to: "s(D,A,p(B,C))", x: "B", text: "Bulb D is added in a row before A. What happens to B?" },
  { id: "branch3", type: "chg", from: "s(A,p(B,C))", to: "s(A,p(B,C,D))", x: "B", text: "A third bulb D is added side by side with B and C. What happens to B?" },
  // more items that separate "used up" and "even split" from physics
  { id: "s2p", type: "cmp", c: "s(A,p(B,C),D)", x: "A", y: "D", text: "A, then B and C side by side, then D. Compare A and D." },
  { id: "pss", type: "cmp", c: "p(s(A,B),s(C,D))", x: "A", y: "D", text: "Two branches, each with two bulbs in a row (A, B and C, D). Compare A and D." },
  { id: "s3ab", type: "cmp", c: "s(A,B,C)", x: "A", y: "B", text: "Three bulbs in a row. Compare the first (A) and the second (B)." },
  { id: "x2nd", type: "cmp2", c: "s(A,B)", c2: "s(C,D)", x: "B", y: "C", text: "Two identical circuits, each with two bulbs in a row. Compare B (second in circuit 1) and C (first in circuit 2)." },
  { id: "p13", type: "cmp", c: "p(A,s(B,C,D))", x: "A", y: "B", text: "One branch has bulb A. The other has B, C and D in a row. Compare A and B." },
  // sequential reasoning: the change happens "after" the bulb asked about
  { id: "tail", up: ["A"], type: "chg", from: "s(A,B)", to: "s(A,B,C)", x: "A", text: "A third bulb C is added in a row at the end, after B. What happens to A?" },
  { id: "rmTail", up: ["A"], type: "chg", from: "s(A,B,C)", to: "s(A,B)", x: "A", text: "The last bulb C is removed and the gap closed with wire. What happens to A?" },
  { id: "grow", type: "chg", from: "s(A,p(B,C))", to: "s(A,p(B,s(C,D)))", x: "B", text: "Bulb D is added in a row with C (B's branch is unchanged). What happens to B?" },
];

export const BOOK = ITEMS.filter(i => i.book).map(i => i.id);
// A stronger textbook-style quiz: the same 8 minus the two questions every model answers alike (p2, sp),
// replaced by two typical items that do discriminate (s3, x1p2).
export const BOOK2 = BOOK.filter(id => id !== "p2" && id !== "sp").concat(["s3", "x1p2"]);
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));

export function optionLabel(item, opt) {
  if (item.type === "chg") return { brighter: "Brighter", same: "Same", dimmer: "Dimmer", off: "Goes out" }[opt];
  return { x: `${item.x} is brighter`, same: "Same", y: `${item.y} is brighter` }[opt];
}
