// src/widgets/types/info-huffman.js
//
// `info-huffman` — Huffman coding of a memoryless source, one symbol or a block
// of symbols at a time:
//
//   - the code tree, built merge by merge;
//   - the codewords (of the likeliest blocks, when there are many);
//   - bits per source symbol against block length, with the entropy.
//
// Params keys, in order: source (select: SOURCE_OPTIONS from
// ../sims/information.js), block (range, symbols per block), merges (range, how
// many merges are shown; large values show the whole tree). No config.

import { registerWidget } from "../registry.js";
import { sfmt } from "../sims/eigen.js";
import { SOURCE_OPTIONS, source, blocks, huffman, entropy, averageLength, shannonLengths, kraft, blockRate } from "../sims/information.js";
import { W, drawPlot, mountShell } from "./green-common.js";

export const DEFAULT_PARAMS = [
  { key: "source", label: "Source", control: "select", options: SOURCE_OPTIONS, default: SOURCE_OPTIONS[1] },
  { key: "block", label: "Symbols per block", control: "range", min: 1, max: 4, step: 1, default: 1 },
  { key: "merges", label: "Merges shown", control: "range", min: 0, max: 31, step: 1, default: 31 },
];

export const MAXLEAVES = 32; // larger codes are computed but not drawn as a tree
export const ROWS = 8;
const H1 = 340, TOP2 = H1 + 10, H2 = 220;
export const HEIGHT = TOP2 + H2;

const rates = new Map();
function ratesFor(src) {
  let r = rates.get(src.name);
  if (!r) { r = [1, 2, 3, 4].map((n) => blockRate(src, n)); rates.set(src.name, r); }
  return r;
}

/** Everything the panels, readout and walk-through quote, for a state. */
export function model(st) {
  const src = source(String(st.source)), n = Math.round(Number(st.block));
  const items = blocks(src, n), ps = items.map((x) => x.p);
  const tree = huffman(ps), lengths = tree.codes.map((c) => c.length);
  const drawn = ps.length <= MAXLEAVES;
  const shown = drawn ? Math.min(tree.merges, Math.round(Number(st.merges))) : tree.merges;
  const H = entropy(src.p), L = averageLength(ps, lengths) / n;
  const all = ratesFor(src);
  // Likeliest first; ties keep the order of the symbols.
  const ranked = items.map((x, i) => ({ ...x, code: tree.codes[i] })).sort((a, b) => (Math.abs(a.p - b.p) > 1e-12 ? b.p - a.p : 0));
  return { src, n, items, tree, lengths, drawn, shown, H, L, shannon: all[n - 1].shannon, all, kraft: kraft(lengths), ranked, longest: Math.max(...lengths), shortest: Math.min(...lengths) };
}

const f = (v) => sfmt(v, 4);
const bits = (v) => `${f(v)} bit${f(v) === "1" ? "" : "s"}`;
const word = (md) => (md.n === 1 ? "symbol" : `block of ${md.n}`);
const prob = (v) => (v < 0.001 ? v.toExponential(1) : sfmt(v, 3));

/** The eight walk-through steps. */
export function walkSteps(md) {
  const { src, n, items, tree, H, L, shannon, longest, shortest } = md;
  const first = tree.nodes[items.length];
  const name = (id) => (id < items.length ? items[id].s : "a merged group");
  return [
    { title: "The source", text: `${src.symbols.map((s, i) => `${s} with probability ${prob(src.p[i])}`).join(", ")}, each drawn independently.` },
    { title: "Entropy", text: `H = ${bits(H)} per symbol. No code that can be decoded can average fewer bits than this.` },
    { title: "Blocks", text: n === 1 ? `Each symbol gets its own codeword: ${items.length} codewords.` : `Symbols are taken ${n} at a time: ${items.length} blocks, each with the product of its symbols' probabilities.` },
    { title: "First merge", text: `Join the two least likely entries, ${name(first.kids[0])} (${prob(tree.nodes[first.kids[0]].p)}) and ${name(first.kids[1])} (${prob(tree.nodes[first.kids[1]].p)}), into one node of probability ${prob(first.p)}.` },
    { title: "Repeat", text: `Keep joining the two least likely nodes until one is left: ${tree.merges} merge${tree.merges === 1 ? "" : "s"} in all.${md.drawn ? " Move Merges shown to watch the tree grow." : ` With more than ${MAXLEAVES} blocks the tree is not drawn.`}` },
    { title: "Read the codewords", text: `Walk from the top of the tree to a leaf, writing 0 for one branch and 1 for the other. ${shortest === longest ? `Every codeword here has ${longest} bit${longest === 1 ? "" : "s"}` : `Codewords here run from ${shortest} to ${longest} bits`}, and none is the start of another.` },
    { title: "The average", text: `The average is ${bits(L)} per symbol, ${f(L - H)} above the entropy. Shannon's simpler lengths, −log₂ p rounded up, would give ${f(shannon)}.` },
    { title: "What to notice", text: src.note },
  ];
}

export function readoutText(md) {
  return [
    `${md.src.name}; ${md.n} symbol${md.n === 1 ? "" : "s"} per block; ${md.items.length} codewords.`,
    `Entropy ${bits(md.H)} per symbol. Huffman average ${bits(md.L)} per symbol (efficiency ${sfmt((100 * md.H) / md.L, 2)} percent).`,
    `Shannon code ${f(md.shannon)}. Kraft sum ${f(md.kraft)}.`,
    md.drawn ? `Merges shown: ${md.shown} of ${md.tree.merges}.` : "",
  ].filter(Boolean).join(" ");
}

export const FULL_LABELS = 9; // trees with more leaves are drawn without probability labels

/**
 * Positions for the drawing. Leaves sit on the base line in tree order; a merged
 * node is drawn at the height of its subtree, over the gap between the leaves of
 * its two children (as near the midpoint of the children as that allows). Each
 * edge then runs above everything in the subtree it passes over, so no two edges cross.
 */
export function treeLayout(tree, K, gap, base, dy) {
  const x = [], y = [], lo = [], hi = [];
  tree.order.forEach((id, i) => { x[id] = 20 + gap * (i + 0.5); y[id] = base; lo[id] = hi[id] = x[id]; });
  for (let id = K; id < tree.nodes.length; id++) {
    const n = tree.nodes[id], [a, b] = n.kids;
    const left = hi[a] < lo[b] ? a : b, right = left === a ? b : a;
    const mid = (x[a] + x[b]) / 2, l = hi[left] + 0.3 * gap, r = lo[right] - 0.3 * gap;
    x[id] = Math.min(r, Math.max(l, mid)); y[id] = base - dy * n.height;
    lo[id] = Math.min(lo[a], lo[b]); hi[id] = Math.max(hi[a], hi[b]);
  }
  return { x, y };
}

function drawTree(p, md, step) {
  const g = p.panel(0, 0, W, H1, [2, 3, 4, 5].includes(step));
  const { tree, items, drawn, shown } = md;
  p.text(g, W / 2, 16, `Huffman tree: one leaf per ${word(md)}`);
  if (!drawn) {
    p.text(g, W / 2, H1 / 2 - 10, `${items.length} leaves are too many to draw.`, "sim-label");
    p.text(g, W / 2, H1 / 2 + 12, `Trees are drawn for up to ${MAXLEAVES}; the list and the plot below still use the whole code.`, "sim-label zs-hint");
    return;
  }
  const K = items.length, gap = (W - 40) / K, base = H1 - 46;
  const built = K + shown; // nodes that exist so far
  const top = tree.nodes[tree.nodes.length - 1].height;
  const dy = (base - 52) / Math.max(1, top);
  const { x, y } = treeLayout(tree, K, gap, base, dy);
  const full = K <= FULL_LABELS; // above this, probabilities would collide: they are in the list
  for (let id = K; id < built; id++) {
    const kids = tree.nodes[id].kids;
    kids.forEach((k, bit) => {
      p.add(g, "path", { d: `M${x[id].toFixed(1)} ${y[id].toFixed(1)} L${x[k].toFixed(1)} ${y[k].toFixed(1)}`, class: `ct-curve ct-curve--${id === built - 1 && shown < tree.merges ? 1 : 0}` });
      if (K <= 16) p.text(g, (x[id] + x[k]) / 2 + (bit ? 7 : -7), (y[id] + y[k]) / 2, String(bit), "sim-label zs-hint");
    });
    p.add(g, "circle", { cx: x[id].toFixed(1), cy: y[id].toFixed(1), r: 3.5, class: "zs-probe" });
    if (full) p.text(g, x[id], y[id] - 8, prob(tree.nodes[id].p), "sim-label zs-hint");
  }
  tree.order.forEach((id) => {
    p.add(g, "circle", { cx: x[id].toFixed(1), cy: base, r: 3.5, class: "zs-probe" });
    if (K <= 16) p.text(g, x[id], base + 17, items[id].s, "sim-label");
    if (full) p.text(g, x[id], base + 33, prob(items[id].p), "sim-label zs-hint");
  });
  if (K > 16) p.text(g, W / 2, base + 24, "too many leaves to label: see the list below", "sim-label zs-hint");
  else if (!full) p.text(g, W / 2, base + 35, "probabilities are in the list below", "sim-label zs-hint");
}

function draw(uid) {
  return (p, md, st, step) => {
    drawTree(p, md, step);
    const w = 370;
    const g = p.panel(0, TOP2, w, H2, [5, 6].includes(step));
    const more = md.ranked.length > ROWS;
    p.text(g, w / 2, TOP2 + 16, more ? `codewords of the ${ROWS} likeliest` : "codewords");
    const col = [60, 150, 270], head = [word(md), "probability", "codeword"];
    head.forEach((s, i) => p.text(g, col[i], TOP2 + 36, s, "sim-label zs-hint"));
    const done = md.shown >= md.tree.merges;
    md.ranked.slice(0, ROWS).forEach((r, i) => {
      const y = TOP2 + 56 + i * 20;
      [r.s, prob(r.p), done ? r.code : "…"].forEach((s, k) => p.text(g, col[k], y, s));
    });
    const x = w + 10, wr = W - x;
    drawPlot(p, {
      x, y: TOP2, w: wr, h: H2, id: `ih-clip-${uid}-r`, title: "bits per symbol", xr: [0.7, 4.3], focus: [1, 6, 7].includes(step),
      curves: [
        { pts: md.all.map((r, i) => [i + 1, r.huffman]), cls: "ct-curve ct-curve--0" },
        { pts: md.all.map((r, i) => [i + 1, r.shannon]), cls: "ct-target ct-curve--1" },
        { pts: [[0.7, md.H], [4.3, md.H]], cls: "ct-ring" },
      ],
      dots: [{ x: md.n, y: md.L }], ticks: [1, 2, 3, 4].map((v) => [v, String(v)]),
      foot: "block length · solid: Huffman · dashed: Shannon · red: H",
    });
  };
}

let uidCounter = 0;
registerWidget("info-huffman", (ctx) => mountShell(ctx, {
  params: DEFAULT_PARAMS,
  label: "Huffman coding: the code tree built by merges, the codewords, and average bits per symbol against block length compared with the entropy",
  idle: "Press Next step ▶ to walk through the code one idea at a time.",
  playLabel: "Build tree ▶",
  play: (s) => {
    const total = Math.min(31, model(s).tree.merges);
    return { key: "merges", start: 0, next: (v) => (v >= total ? null : v + 1) };
  },
  height: HEIGHT, drag: false,
  model, steps: walkSteps, readout: readoutText, draw: draw(++uidCounter),
}));
