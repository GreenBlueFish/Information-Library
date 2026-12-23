// The Reset button and fitting layout every demo gets (src/widgets/demo-shell.js).
// The reset checks run over every widget on every page of the library, so a new
// widget type is covered as soon as a page uses it.

import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "../../harness.js";
import { ensureDom } from "../../dom.js";
import { mountWidget, registerWidget, hasWidget } from "../../../src/widgets/registry.js";

const dom = await ensureDom();
const ROOT = fileURLToPath(new URL("../../../", import.meta.url));

async function withDocument(fn) {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", { value: dom.document, configurable: true, writable: true });
  try {
    return await fn();
  } finally {
    if (prev) Object.defineProperty(globalThis, "document", prev);
    else delete globalThis.document;
  }
}

/** Every widget spec on every page, by type. */
function pageSpecs() {
  const byType = new Map();
  const walk = (node, route) => {
    if (Array.isArray(node)) return node.forEach((n) => walk(n, route));
    if (!node || typeof node !== "object") return;
    if (node.type === "widget" && node.widget) {
      const list = byType.get(node.widget.type) ?? [];
      list.push({ route, spec: node.widget });
      byType.set(node.widget.type, list);
    }
    Object.values(node).forEach((n) => walk(n, route));
  };
  for (const file of readdirSync(`${ROOT}content/pages`, { recursive: true })) {
    if (file.endsWith(".json")) walk(JSON.parse(readFileSync(`${ROOT}content/pages/${file}`, "utf8")), file);
  }
  return byType;
}

/** Everything a reader can see: the markup and what each control holds. */
function snapshot(box) {
  const values = [...box.querySelectorAll("input, select")].map((el) => String(el.value));
  return box.innerHTML.replace(/-(p?)clip-\d+/g, "-$1clip") + "|" + values.join(",");
}

function fire(el, type) {
  const view = el.ownerDocument.defaultView ?? dom.window;
  el.dispatchEvent(new view.Event(type, { bubbles: true }));
}

/** Move every control and press every button except Reset. */
function disturb(box) {
  for (const select of box.querySelectorAll("select")) {
    const options = [...select.querySelectorAll("option")];
    const last = options[options.length - 1];
    const other = last && select.value === last.value ? options[0] : last; // always a different choice
    if (!other) continue;
    for (const o of options) o.selected = o === other;
    if (select.value !== other.value) select.value = other.value;
    fire(select, "input");
    fire(select, "change");
  }
  for (const input of box.querySelectorAll("input")) {
    const [lo, hi] = ["min", "max"].map((k) => input.getAttribute(k) || String(input[k] ?? "")); // some DOMs keep only the property
    input.value = input.value === (hi || "1") ? lo || "0" : hi || "1";
    fire(input, "input");
    fire(input, "change");
  }
  for (const button of box.querySelectorAll("button:not(.widget__reset)")) fire(button, "click");
}

const specs = pageSpecs();
const types = readdirSync(`${ROOT}src/widgets/types`).filter((f) => f.endsWith(".js"));
/** Register the real widgets afresh: other test files clear or stub the registry. */
async function register() {
  for (const file of types) await import(`../../../src/widgets/types/${file}?shell=${Math.random()}`);
}

describe("widgets/demo-shell: Reset on every demo", () => {
  it("covers every widget type the pages use", () => withDocument(async () => {
    await register();
    expect(specs.size >= 15).toBe(true);
    for (const type of specs.keys()) expect(hasWidget(type)).toBe(true);
  }));

  for (const [type, list] of specs) {
    it(`${type}: Reset puts every control and drawing back (${Math.min(list.length, 12)} pages)`, () =>
      withDocument(async () => {
        await import(`../../../src/widgets/types/${type}.js?shell=${Math.random()}`);
        const step = Math.max(1, Math.floor(list.length / 12));
        for (const { spec } of list.filter((_, i) => i % step === 0).slice(0, 12)) {
          const box = dom.freshMount();
          const handle = dom.document.createElement("div");
          const instance = mountWidget(spec, box);
          box.appendChild(handle); // as src/resize.js does
          const original = snapshot(box);
          const declared = JSON.stringify(spec);
          expect(box.querySelectorAll(".widget__head > .widget__reset").length).toBe(1);
          for (let round = 0; round < 2; round++) {
            disturb(box);
            expect(snapshot(box) !== original).toBe(true);
            fire(box.querySelector(".widget__reset"), "click");
            expect(snapshot(box)).toBe(original);
          }
          expect(box.lastChild === handle).toBe(true);
          expect(JSON.stringify(spec)).toBe(declared);
          instance.destroy();
        }
      }));
  }
});

describe("widgets/demo-shell: the wrapper", () => {
  it("destroys the old widget on Reset, and the new one on destroy", () =>
    withDocument(() => {
      const log = [];
      let n = 0;
      registerWidget("test-shell", ({ container }) => {
        const id = ++n;
        const root = container.ownerDocument.createElement("div");
        root.className = "widget";
        for (const cls of ["widget__title", "widget__controls", "widget__plot", "widget__readout"]) {
          const child = container.ownerDocument.createElement("div");
          child.className = cls;
          root.appendChild(child);
        }
        container.appendChild(root);
        return { update: (v) => log.push(`update ${id} ${v}`), destroy: () => log.push(`destroy ${id}`) };
      });
      const box = dom.freshMount();
      const instance = mountWidget({ type: "test-shell" }, box);
      fire(box.querySelector(".widget__reset"), "click");
      instance.update("x");
      instance.destroy();
      expect(log).toEqual(["destroy 1", "update 2 x", "destroy 2"]);
      expect(box.querySelectorAll(".widget").length).toBe(1);
      expect(box.querySelectorAll(".widget__head > .widget__title").length).toBe(1);
      expect(box.querySelector(".widget__stage > .widget__plot") !== null).toBe(true);
      expect(box.querySelector(".widget__panel > .widget__controls") !== null).toBe(true);
      expect(box.querySelector(".widget__info > .widget__readout") !== null).toBe(true);
    }));
});
