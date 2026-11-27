// src/widgets/demo-shell.js
//
// What every demo gets for free, whatever its type: the registry passes each
// mounted widget through `wrapDemo`, so a new widget type needs no code of its
// own for either of these.
//
//   - A "Reset demo" button, top right. It destroys the widget and mounts it
//     again from the page's spec, so every slider, chosen example, walk-through
//     step, 3D view and simulation state is as the page first opened.
//   - A layout that fits the window (styled in alexandria.css, "Demo layout"):
//     the drawings in `.widget__stage`, their height capped to the viewport,
//     the controls (`.widget__panel`) and readouts (`.widget__info`) beside
//     them on a wide screen and under them on a narrow one.
//
// A widget only has to follow the usual structure: one `.widget` card appended
// to the container, drawings in `.widget__plot` hosts, controls in
// `.widget__controls` / `.widget__actions`; anything else is treated as a
// readout. It must not keep appending to the card after mount returns, and its
// `destroy()` must stop timers, sounds and listeners outside its own DOM.

// Drawings flatter than this (height / width, all of them together), like a
// fretboard or a keyboard, keep the full width with the controls under them.
const FLAT = 0.4;

const has = (el, name) => !!el.classList && el.classList.contains(name);

/** height / width of a plot host's drawing, from its viewBox. */
function aspect(host) {
  const box = host.querySelector("svg")?.getAttribute("viewBox");
  const [, , w, h] = String(box ?? "").trim().split(/[\s,]+/).map(Number);
  return w > 0 && h > 0 ? h / w : 0.6;
}

/** Add the Reset button and the layout groups to a freshly mounted card. */
function decorate(root, onReset) {
  const doc = root.ownerDocument;
  const make = (cls, tag = "div") => {
    const el = doc.createElement(tag);
    el.className = cls;
    return el;
  };
  const children = [...root.children];

  const head = make("widget__head");
  const title = children.find((c) => has(c, "widget__title"));
  if (title) head.appendChild(title);
  const reset = make("widget__reset", "button");
  reset.type = "button";
  reset.textContent = "↺ Reset demo";
  reset.title = "Put this demo back to the page's settings";
  reset.addEventListener("click", onReset);
  head.appendChild(reset);

  const rest = children.filter((c) => c !== title);
  const plots = rest.filter((c) => has(c, "widget__plot"));
  if (plots.length === 0) {
    root.insertBefore(head, root.firstChild);
    return reset;
  }

  const body = make("widget__body");
  const stage = make("widget__stage");
  const side = make("widget__side");
  const panel = make("widget__panel");
  const info = make("widget__info");
  for (const child of rest) {
    if (has(child, "widget__plot")) stage.appendChild(child);
    else if (has(child, "widget__controls") || has(child, "widget__actions")) panel.appendChild(child);
    else info.appendChild(child);
  }
  const aspects = plots.map(aspect);
  const total = aspects.reduce((a, b) => a + b, 0);
  plots.forEach((p, i) => p.style?.setProperty("--share", (aspects[i] / total).toFixed(3)));
  if (total < FLAT) body.setAttribute("data-flat", "");
  side.append(panel, info);
  body.append(stage, side);
  root.append(head, body);
  return reset;
}

/**
 * Mount a widget with its Reset button and fitting layout.
 *
 * @param {(ctx: object) => {update: Function, destroy: Function}} mountFn
 * @param {{container: HTMLElement, spec: object, onState?: Function}} ctx
 * @returns The widget's instance; when decorated, a stand-in that stays valid
 *   across resets.
 */
export function wrapDemo(mountFn, ctx) {
  const { container } = ctx;
  let current = null;
  let nodes = [];
  let button = null;

  // Mount into the container, then move what was added to just before `anchor`.
  const mount = (anchor) => {
    const before = new Set(container.childNodes ?? []);
    current = mountFn(ctx);
    nodes = [...(container.childNodes ?? [])].filter((n) => !before.has(n));
    const root = nodes.find((n) => has(n, "widget"));
    button = root ? decorate(root, reset) : null;
    if (anchor) for (const n of nodes) container.insertBefore(n, anchor);
  };

  function reset() {
    // Something else may live in the container after the widget (the resize
    // handle): the new card goes back in the same place.
    const anchor = nodes[nodes.length - 1]?.nextSibling ?? null;
    try {
      current?.destroy();
    } catch {
      // The card is being thrown away regardless.
    }
    for (const n of nodes) n.remove();
    mount(anchor);
    button?.focus?.({ preventScroll: true });
  }

  mount(null);
  // No `.widget` card (an unusual widget, or a stub DOM): leave it as it is.
  if (!button || !current) return current;
  return {
    update: (partial) => current.update(partial),
    destroy: () => current.destroy(),
  };
}
