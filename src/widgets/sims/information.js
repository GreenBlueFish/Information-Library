// src/widgets/sims/information.js
//
// Maths for the Information Theory widgets (info-channel, info-huffman):
// binary-input channels and Huffman coding. Pure functions; entropies in bits.

export const log2 = (v) => Math.log(v) / Math.LN2;
const term = (p) => (p > 0 ? -p * log2(p) : 0);
export const entropy = (ps) => ps.reduce((s, p) => s + term(p), 0);
export const h2 = (p) => term(p) + term(1 - p);

// --- binary-input channels -------------------------------------------------

/** Each channel: outputs, and matrix(e) with rows P(Y | X = 0), P(Y | X = 1). */
export const CHANNELS = [
  { name: "binary symmetric", noise: "crossover probability", outputs: ["0", "1"], matrix: (e) => [[1 - e, e], [e, 1 - e]],
    capacity: (e) => 1 - h2(e), best: () => 0.5,
    note: "At crossover 0.5 the output says nothing about the input, and at 1 every bit is flipped for certain, which loses nothing: the capacity is back to 1 bit." },
  { name: "binary erasure", noise: "erasure probability", outputs: ["0", "?", "1"], matrix: (e) => [[1 - e, e, 0], [0, e, 1 - e]],
    capacity: (e) => 1 - e, best: () => 0.5,
    note: "The receiver knows which symbols were lost, so the capacity falls in a straight line: exactly the fraction that gets through." },
  { name: "Z-channel", noise: "probability that a 1 arrives as 0", outputs: ["0", "1"], matrix: (e) => [[1, 0], [e, 1 - e]],
    capacity: (e) => (e >= 1 ? 0 : log2(1 + (1 - e) * e ** (e / (1 - e)))),
    best: (e) => (e >= 1 ? 1 / Math.E : 1 / ((1 - e) * (1 + 2 ** (h2(e) / (1 - e))))),
    note: "Only 1s are ever damaged, so once there is any noise the best input sends 1 less than half the time." },
];
export const CHANNEL_OPTIONS = CHANNELS.map((c) => c.name);
export const channel = (name) => CHANNELS.find((c) => c.name === name) ?? CHANNELS[0];

/** All the entropies for P(X = 1) = p through channel c with noise e. */
export function channelStats(c, p, e) {
  const m = c.matrix(e), px = [1 - p, p];
  const joint = m.map((row, x) => row.map((v) => px[x] * v));
  const py = m[0].map((_, y) => joint[0][y] + joint[1][y]);
  const HX = h2(p), HY = entropy(py), HXY = entropy(joint.flat());
  const clean = (v) => (Math.abs(v) < 1e-12 ? 0 : v);
  return { m, px, py, joint, HX, HY, HXY, HYgX: clean(HXY - HX), HXgY: clean(HXY - HY), I: clean(Math.max(0, HX + HY - HXY)) };
}

// --- Huffman coding --------------------------------------------------------

export const SOURCES = [
  { name: "four symbols, halving", symbols: ["A", "B", "C", "D"], p: [0.5, 0.25, 0.125, 0.125],
    note: "Every probability is a power of one half, so the code lengths equal −log₂ p and the average length equals the entropy exactly." },
  { name: "five symbols", symbols: ["A", "B", "C", "D", "E"], p: [0.4, 0.2, 0.2, 0.1, 0.1],
    note: "The probabilities are not powers of one half, so whole-number code lengths cannot match −log₂ p and a small gap above the entropy remains." },
  { name: "three symbols, uneven", symbols: ["A", "B", "C"], p: [0.7, 0.2, 0.1],
    note: "The common symbol deserves about half a bit but must get a whole one; coding blocks of symbols shares the waste out." },
  { name: "biased coin", symbols: ["H", "T"], p: [0.9, 0.1],
    note: "One symbol at a time cannot beat 1 bit per toss, although the entropy is under half a bit. Longer blocks close most of the gap." },
  { name: "very biased coin", symbols: ["H", "T"], p: [0.99, 0.01],
    note: "The entropy is tiny, yet blocks of four still need more than a quarter of a bit per toss. Arithmetic coding handles such sources far better." },
  { name: "fair die", symbols: ["1", "2", "3", "4", "5", "6"], p: [1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6],
    note: "Six lies between 4 and 8, so coded one at a time some faces get 2 bits and others 3. A block of n faces has 6ⁿ equally likely values, never a power of 2, so a small gap above the entropy always remains." },
];
export const SOURCE_OPTIONS = SOURCES.map((s) => s.name);
export const source = (name) => SOURCES.find((s) => s.name === name) ?? SOURCES[0];

/** The symbols of blocks of n independent symbols. */
export function blocks(src, n) {
  let out = [{ s: "", p: 1 }];
  for (let i = 0; i < n; i++) out = out.flatMap((a) => src.symbols.map((s, k) => ({ s: a.s + s, p: a.p * src.p[k] })));
  return out;
}

/**
 * Huffman's algorithm. Nodes 0 … K−1 are the symbols; each merge appends a node.
 * Ties go to the node made earliest. The likelier child takes bit 0.
 */
export function huffman(ps) {
  const nodes = ps.map((p, id) => ({ id, p, kids: null, height: 0 }));
  const less = (a, b) => (Math.abs(a.p - b.p) > 1e-12 * Math.max(a.p, b.p) ? a.p < b.p : a.id < b.id);
  const heap = [];
  const push = (n) => {
    heap.push(n);
    for (let i = heap.length - 1; i > 0;) { const j = (i - 1) >> 1; if (!less(heap[i], heap[j])) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let m = i; const l = 2 * i + 1;
        if (l < heap.length && less(heap[l], heap[m])) m = l;
        if (l + 1 < heap.length && less(heap[l + 1], heap[m])) m = l + 1;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]]; i = m;
      }
    }
    return top;
  };
  nodes.forEach(push);
  while (heap.length > 1) {
    const small = pop(), next = pop();
    const n = { id: nodes.length, p: small.p + next.p, kids: [next.id, small.id], height: 1 + Math.max(small.height, next.height) };
    nodes.push(n); push(n);
  }
  const codes = ps.map(() => ""), order = [];
  const walk = (id, code) => {
    const n = nodes[id];
    if (!n.kids) { codes[id] = code; order.push(id); return; }
    walk(n.kids[0], `${code}0`); walk(n.kids[1], `${code}1`);
  };
  walk(nodes.length - 1, "");
  return { nodes, codes, order, merges: nodes.length - ps.length };
}

export const averageLength = (ps, lengths) => ps.reduce((s, p, i) => s + p * lengths[i], 0);
/** Shannon's lengths ⌈−log₂ p⌉ (the small subtraction guards exact powers of one half). */
export const shannonLengths = (ps) => ps.map((p) => Math.ceil(-log2(p) - 1e-9));
export const kraft = (lengths) => lengths.reduce((s, l) => s + 2 ** -l, 0);

/** Bits per source symbol when blocks of n symbols are coded together. */
export function blockRate(src, n) {
  const b = blocks(src, n), ps = b.map((x) => x.p);
  return {
    huffman: averageLength(ps, huffman(ps).codes.map((c) => c.length)) / n,
    shannon: averageLength(ps, shannonLengths(ps)) / n,
  };
}
