// src/widgets/types/machine-3d.js
//
// `machine-3d` — an electric machine to look at from all sides, cut open, take
// apart and run. Drag the picture to turn it, slide "Take apart" to pull the
// parts off along the shaft, click a part (in the picture or in the list) to
// read what it does, take it off or hide the rest, and press "Run" to see the
// rotor turn with the currents in colour and the two fields as arrows.
//
// The shapes and currents come from ../sims/machines.js. Drawn with WebGL, no
// library. Where WebGL is missing, the list of parts and texts still works.
//
// Params keys: machine (select), apart (0–100 %), cut (0–180 degrees, how much
// of the standing parts is cut away), speed (0.1–2). config.machines limits
// the choice. Styled by the .m3-* classes in alexandria.css.

import { registerWidget } from "../registry.js";
import { buildFrame, buildControlPanel, buildActions, buildReadout } from "../sim-kit.js";
import { MACHINES, machine, running, moved, wire, turned, join } from "../sims/machines.js";

const NAMES = Object.keys(MACHINES);
export const defaultParams = (names) => [
  { key: "machine", label: "Machine", control: "select", options: names, default: names[0] },
  { key: "apart", label: "Take apart (%)", control: "range", min: 0, max: 100, step: 1, default: 0 },
  { key: "cut", label: "Cut open while together (degrees)", control: "range", min: 0, max: 180, step: 5, default: 90 },
  { key: "speed", label: "Speed when running", control: "range", min: 0.1, max: 2, step: 0.1, default: 0.6 },
];

// --- Small matrix kit (column-major, as WebGL wants it) -----------------------

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
/** The camera: the shaft lies across the picture, turned by az and tilted by el (degrees), at a distance. */
export function camera(az, el, dist, aspect, mid = 0, cx = 0, cy = 0) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(e), se = Math.sin(e);
  // shaft (z) to the right, y up, x away from the viewer; then turned and tilted
  const Z = [ca, se * sa, -ce * sa], view = new Float32Array([-sa, se * ca, -ce * ca, 0, 0, ce, se, 0, ...Z, 0, -mid * Z[0], -mid * Z[1], -dist - mid * Z[2], 1]);
  const f = 1 / Math.tan(0.24), n = dist * 0.2, q = dist * 3; return { view, proj: new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, cx, cy, (q + n) / (n - q), -1, 0, 0, (2 * q * n) / (n - q), 0]) };
}
/** Where a point [x, y, z] of the machine lands in the picture, both from -1 to 1. */
export function lands(cam, [x, y, z]) { const V = cam.view, P = cam.proj, e = [0, 1, 2].map((k) => V[k] * x + V[4 + k] * y + V[8 + k] * z + V[12 + k]); return [(P[0] * e[0] + P[8] * e[2]) / -e[2], (P[5] * e[1] + P[9] * e[2]) / -e[2]]; }
/** A camera that just holds every cylinder [x, y, radius, z0, z1] and puts them in the middle. */
export function fit(az, el, aspect, cylinders) {
  const mid = (Math.min(...cylinders.map((c) => c[3])) + Math.max(...cylinders.map((c) => c[4]))) / 2, P = cylinders.flatMap(([x, y, r, a, b]) => Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8), i % 2 ? a : b])).concat(cylinders.flatMap(([x, y, r, a, b]) => Array.from({ length: 16 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8), i % 2 ? b : a])));
  const box = (d) => { const c = camera(az, el, d, aspect, mid), q = P.map((p) => lands(c, p)), X = q.map((v) => v[0]), Y = q.map((v) => v[1]); return [Math.min(...X), Math.max(...X), Math.min(...Y), Math.max(...Y)]; };
  let lo = 3, hi = 80; for (let i = 0; i < 18; i++) { const d = (lo + hi) / 2, near = Math.max(...P.map((p) => { const v = camera(az, el, d, aspect, mid).view; return v[2] * p[0] + v[6] * p[1] + v[10] * p[2] + v[14]; })), b = box(d); if (near > -d * 0.25 || b[1] - b[0] > 1.88 || b[3] - b[2] > 1.84) lo = d; else hi = d; }
  const b = box(hi); return camera(az, el, hi, aspect, mid, (b[0] + b[1]) / 2, (b[2] + b[3]) / 2);
}
/** Colour of a conductor: its own at rest, red towards you, blue away. */
export const shade = (base, i) => { const k = Math.min(1, Math.abs(i)), to = i > 0 ? [0.95, 0.16, 0.14] : [0.14, 0.36, 1]; return base.map((v, j) => v + (to[j] - v) * k); };

const VS = `attribute vec3 p,n;uniform mat4 V,P;uniform float r;uniform vec3 o;varying vec3 N,W,E;void main(){float c=cos(r),s=sin(r);mat3 R=mat3(c,s,0.,-s,c,0.,0.,0.,1.);vec3 q=R*p;W=vec3(q.xy,p.z);vec4 e=V*vec4(q+o,1.);N=mat3(V)*(R*n);E=e.xyz;gl_Position=P*e;}`;
const FS = `precision mediump float;varying vec3 N,W,E;uniform vec3 c;uniform vec2 cut;uniform float lam,hi,flat_;void main(){if(cut.y>0.){float a=atan(W.y,W.x)-cut.x;a=mod(a+3.14159265,6.2831853)-3.14159265;if(abs(a)<cut.y)discard;}if(flat_>.5){gl_FragColor=vec4(c,1.);return;}vec3 n=normalize(N),v=normalize(-E);if(dot(n,v)<0.)n=-n;vec3 l=normalize(vec3(-.35,.75,.6));float d=max(dot(n,l),0.),s=pow(max(dot(reflect(-l,n),v),0.),24.);vec3 k=c*(.4+.5*d+.42*max(dot(n,v),0.))+s*.16;if(lam>.5)k*=.93+.07*sin(W.z*190.);k=mix(k,vec3(1.,.78,.15),hi*.55);gl_FragColor=vec4(k,1.);}`;

/** The WebGL part. Returns null where there is none. */
function makePainter(canvas) {
  let gl = null; try { gl = canvas.getContext?.("webgl", { antialias: true, alpha: true, preserveDrawingBuffer: true }) ?? null; } catch { gl = null; }
  if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr); const U = {}; for (const k of ["V", "P", "r", "o", "c", "cut", "lam", "hi", "flat_"]) U[k] = gl.getUniformLocation(pr, k); const ap = gl.getAttribLocation(pr, "p"), an = gl.getAttribLocation(pr, "n"); gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(an); gl.enable(gl.DEPTH_TEST);
  const store = new Map(), buffer = (m) => { if (!store.has(m)) { const n = m.p.length / 3, d = new Float32Array(n * 6); for (let i = 0; i < n; i++) { d.set(m.p.slice(3 * i, 3 * i + 3), 6 * i); d.set(m.n.slice(3 * i, 3 * i + 3), 6 * i + 3); } const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); store.set(m, { b, n }); } return store.get(m); };
  return {
    clearMeshes() { for (const { b } of store.values()) gl.deleteBuffer(b); store.clear(); },
    lost() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    /** items: { mesh, color, turn, off, cut: [middle, half], lam, hi } */
    draw(items, cam, flat = false) { gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniformMatrix4fv(U.V, false, cam.view); gl.uniformMatrix4fv(U.P, false, cam.proj); gl.uniform1f(U.flat_, flat ? 1 : 0); for (const q of items) { const { b, n } = buffer(q.mesh); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(an, 3, gl.FLOAT, false, 24, 12); gl.uniform1f(U.r, q.turn ?? 0); gl.uniform3fv(U.o, q.off); gl.uniform3fv(U.c, q.color); gl.uniform2fv(U.cut, q.cut ?? [0, 0]); gl.uniform1f(U.lam, q.lam ? 1 : 0); gl.uniform1f(U.hi, q.hi ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, n); } },
    pixel(x, y) { const d = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; },
  };
}

/** An arrow of length 1 along +x, from the shaft outwards. */
const ARROW = (() => { const t = join(turned([[0, -0.85], [0.045, -0.85], [0.045, 0.62], [0.14, 0.62], [0, 0.95]]), wire([[0, 0, -0.85], [0, 0, -0.8]], 0.045)), swap = (v) => { const o = []; for (let i = 0; i < v.length; i += 3) o.push(v[i + 2], v[i + 1], -v[i]); return o; }; return { p: swap(t.p), n: swap(t.n) }; })();
const GREEN = [0.1, 0.62, 0.32], PURPLE = [0.6, 0.25, 0.85];

/** The order in which a mechanic would take the parts off: outer ones first. */
export const order = (m) => m.parts.map((p, i) => i).sort((a, b) => Math.abs(m.parts[b].z) - Math.abs(m.parts[a].z));

function mountMachine3d(ctx) {
  const spec = ctx.spec ?? {}, only = Array.isArray(spec.config?.machines) ? spec.config.machines.filter((n) => MACHINES[n]) : [], names = only.length ? only : NAMES, { doc, root } = buildFrame(ctx.container, spec);
  let m, picked = null, off = new Set(), alone = false, run = false, time = 0, last = 0, az = -52, el = 22, turnedBy = false, dead = false, frame = 0, drag = null, walk = -1, dirty = true;
  const panel = buildControlPanel(doc, root, spec.params?.length ? spec.params : defaultParams(names), (_, key) => { if (key === "machine") load(); else ask(); });
  const host = doc.createElement("div"); host.className = "m3-stage"; let canvas; try { canvas = doc.createElement("canvas"); } catch { canvas = doc.createElement("div"); } canvas.className = "m3-canvas"; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", "A machine in three dimensions. Drag to turn it, click a part to read about it. All parts are also in the list below."); host.appendChild(canvas); const tag = doc.createElement("span"); tag.className = "m3-tag"; tag.hidden = true; host.appendChild(tag); root.appendChild(host);
  const paint = makePainter(canvas); if (!paint) { canvas.hidden = true; const p = doc.createElement("p"); p.className = "m3-none"; p.textContent = "This browser cannot draw in 3D. The parts are listed below."; host.appendChild(p); }
  const acts = buildActions(doc, root, [
    { label: "Run ▶", onClick: () => { run = !run; if (run) { panel.update({ apart: 0 }); picked = null; tell(); } acts.buttons[0].textContent = run ? "Stop ■" : "Run ▶"; last = 0; ask(); } },
    { label: "Next part ▶", onClick: () => { const o = order(m); walk = (walk + 1) % o.length; pick(m.parts[o[walk]].id); if (Number(panel.state.apart) < 60) panel.update({ apart: 100 }); stop(); ask(); } },
    { label: "Take this part off", secondary: true, onClick: () => { if (!picked) return; if (off.has(picked)) off.delete(picked); else off.add(picked); tell(); ask(); } },
    { label: "Show only this part", secondary: true, onClick: () => { alone = picked ? !alone : false; tell(); ask(); } },
    { label: "Put together", secondary: true, onClick: () => { off.clear(); alone = false; picked = null; walk = -1; panel.update({ apart: 0 }); tell(); ask(); } },
  ]);
  const chips = doc.createElement("div"); chips.className = "m3-parts"; chips.setAttribute("aria-label", "Parts"); root.appendChild(chips); const read = buildReadout(doc, root);
  const stop = () => { run = false; acts.buttons[0].textContent = "Run ▶"; };
  const part = (id) => m.parts.find((p) => p.id === id);
  function pick(id) { picked = id; alone = alone && !!id; tell(); ask(); }
  function tell() {
    const p = picked && part(picked); read.textContent = p ? `${p.name}. ${p.text}` : run ? m.fields.note ?? "" : "Drag to turn. Slide to take apart. Click a part to read what it does.";
    acts.buttons[2].textContent = picked && off.has(picked) ? "Put this part back" : "Take this part off"; acts.buttons[3].textContent = alone ? "Show all parts" : "Show only this part"; for (const k of [2, 3]) acts.buttons[k].disabled = !picked;
    for (const c of Array.from(chips.childNodes)) { const id = c.getAttribute("data-part"); c.className = `m3-part${id === picked ? " m3-part--on" : ""}${off.has(id) ? " m3-part--off" : ""}`; c.setAttribute("aria-pressed", String(id === picked)); }
  }
  function load() {
    m = machine(String(panel.state.machine)); paint?.clearMeshes(); picked = null; off = new Set(); alone = false; time = 0; walk = -1; while (chips.firstChild) chips.removeChild(chips.firstChild);
    for (const i of order(m)) { const p = m.parts[i], c = doc.createElement("button"); c.type = "button"; c.setAttribute("data-part", p.id); c.textContent = p.name; c.addEventListener("click", () => pick(picked === p.id ? null : p.id)); chips.appendChild(c); } tell(); ask();
  }
  const seen = (id) => !off.has(id) && (!alone || id === picked);
  function scene(flat) {
    const x = Number(panel.state.apart) / 100, s = running(m, time, run ? 1 : 0), half = ((Number(panel.state.cut) * Math.PI) / 360) * Math.max(0, 1 - 2.5 * x), items = [];
    m.pieces.forEach((q) => { if (!seen(q.part)) return; const i = q.amp && run ? q.amp(s) : 0; items.push({ mesh: q.mesh, turn: q.turn ? s.rot : 0, off: moved(m, q, x), cut: q.turn ? [0, 0] : [2.3, half], lam: q.lam && !flat, hi: q.part === picked, color: flat ? [(m.parts.findIndex((p) => p.id === q.part) + 1) / 32, 0, 0] : shade(q.color, i), part: q.part }); });
    if (run && !flat && x < 0.05 && !alone && m.fields.stator) { const z = Math.max(...m.pieces.filter((q) => q.part !== "shaft").map((q) => q.mesh.top ?? (q.mesh.top = q.mesh.p.reduce((a, v, i) => (i % 3 === 2 && v > a ? v : a), -9)))) + 0.16; items.push({ mesh: ARROW, turn: m.fields.stator(s), off: [0, 0, z], color: GREEN }, { mesh: ARROW, turn: m.fields.rotor(s), off: [0, 0, z + 0.12], color: PURPLE }); }
    return items;
  }
  function view() {
    const x = Number(panel.state.apart) / 100, C = [];
    for (const q of m.pieces) { if (!seen(q.part)) continue; if (!q.box) { let r = 0, a = 9, b = -9; for (let i = 0; i < q.mesh.p.length; i += 3) { r = Math.max(r, Math.hypot(q.mesh.p[i], q.mesh.p[i + 1])); a = Math.min(a, q.mesh.p[i + 2]); b = Math.max(b, q.mesh.p[i + 2]); } q.box = [r, a, b]; } const o = moved(m, q, x); C.push([o[0], o[1], q.box[0], q.box[1] + o[2], q.box[2] + o[2]]); }
    if (!C.length) C.push([0, 0, 1, -1, 1]); return fit(turnedBy ? az : az + 14 * x, el, canvas.width / Math.max(1, canvas.height), C);
  }
  function size() { const w = canvas.clientWidth || 720, h = canvas.clientHeight || 420, k = Math.min(2, globalThis.devicePixelRatio || 1); if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); } }
  function draw(now) { frame = 0; if (dead || !paint) return; if (run) { if (last) time += Math.min(0.1, (now - last) / 1000) * Number(panel.state.speed) * 2; last = now; } if (dirty || run) { size(); paint.draw(scene(false), view()); dirty = false; } if (run) next(); }
  const next = () => { const raf = globalThis.requestAnimationFrame; if (!frame && typeof raf === "function") frame = raf(draw); };
  function ask() { dirty = true; next(); }
  function hit(ev) { const b = canvas.getBoundingClientRect(); if (!paint || !b.width) return null; size(); paint.draw(scene(true), view(), true); const k = canvas.width / b.width, d = paint.pixel(Math.round((ev.clientX - b.left) * k), canvas.height - 1 - Math.round((ev.clientY - b.top) * k)); paint.draw(scene(false), view()); return d[3] ? m.parts[Math.round((d[0] / 255) * 32) - 1]?.id ?? null : null; }
  const on = [["pointerdown", (ev) => { drag = { x: ev.clientX, y: ev.clientY, az: turnedBy ? az : az + 0.14 * Number(panel.state.apart), el, far: false }; if (ev.pointerId !== undefined) canvas.setPointerCapture?.(ev.pointerId); }], ["pointermove", (ev) => {
    if (drag) { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (Math.hypot(dx, dy) > 4) drag.far = true; if (drag.far) { turnedBy = true; az = drag.az + dx * 0.45; el = Math.max(-80, Math.min(80, drag.el + dy * 0.35)); ask(); } }
    else if (!run && ev.pointerType === "mouse") { const id = hit(ev), b = canvas.getBoundingClientRect(); tag.hidden = !id; if (id) { tag.textContent = part(id).name; tag.style.left = `${ev.clientX - b.left + 14}px`; tag.style.top = `${ev.clientY - b.top + 10}px`; } canvas.style.cursor = id ? "pointer" : "grab"; } }],
  ["pointerup", (ev) => { const click = drag && !drag.far; drag = null; if (click) pick(hit(ev)); }], ["pointercancel", () => { drag = null; }], ["pointerleave", () => { tag.hidden = true; }]];
  for (const [k, f] of on) canvas.addEventListener(k, f); const watch = typeof globalThis.ResizeObserver === "function" ? new globalThis.ResizeObserver(() => ask()) : null; watch?.observe(canvas);
  load();
  return {
    update(partial) { const before = panel.state.machine; if (panel.update(partial)) { if (panel.state.machine !== before) load(); else ask(); } },
    destroy() { dead = true; run = false; if (frame) globalThis.cancelAnimationFrame?.(frame); watch?.disconnect(); for (const [k, f] of on) canvas.removeEventListener(k, f); panel.destroy(); acts.destroy(); paint?.clearMeshes(); paint?.lost(); root.remove(); },
  };
}

registerWidget("machine-3d", mountMachine3d);
