// Development React so the mounted harness exercises the actual
// StrictMode effect-replay lifecycle (M1-R01), as in src/main.jsx.
process.env.NODE_ENV = "development";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createReadOnlyMapView,
  createReadOnlySetView,
  negotiateCapabilities,
  validateInteractionIntent,
  validateRepresentationInstance,
  validateRepresentationModule,
  REPRESENTATION_CONTRACT_VERSION,
} from "../src/visualization/representations/contracts.js";
import {
  createRepresentationRegistry,
  defaultRepresentationRegistry,
  resolveActiveRepresentation,
  resolveCompatibleRepresentation,
  resolveLegacyLineGraphRepresentation,
  BUILTIN_REPRESENTATIONS,
} from "../src/visualization/representations/registry.js";
import { tubesRepresentation } from "../src/visualization/representations/tubes.js";
import { bipartiteRepresentation } from "../src/visualization/representations/bipartite.js";
import { matrixRepresentation } from "../src/visualization/representations/matrix.js";

// --- Registry: ordering, default, duplicate rejection, unavailable ---------
assert.deepEqual(defaultRepresentationRegistry.list().map(m => m.id),
  ["tubes", "bipartite", "matrix"], "deterministic selector order");
assert.equal(defaultRepresentationRegistry.defaultModule().id, "tubes", "Tubes is the safe default");
assert.equal(defaultRepresentationRegistry.resolve("matrix").id, "matrix");
assert.equal(defaultRepresentationRegistry.resolve("nope").id, "tubes",
  "unknown id falls back to the safe default");
assert.equal(defaultRepresentationRegistry.resolve(null).id, "tubes");
const shuffled = createRepresentationRegistry(
  [matrixRepresentation, tubesRepresentation, bipartiteRepresentation],
);
assert.deepEqual(shuffled.list().map(m => m.id), ["tubes", "bipartite", "matrix"],
  "ordering is by declared order, not registration order");
assert.throws(
  () => createRepresentationRegistry([tubesRepresentation, tubesRepresentation]),
  /duplicate representation id "tubes"/,
  "duplicate IDs are rejected",
);
const unavailableMatrix = { ...matrixRepresentation, available: false, unavailableReason: "test" };
const withUnavailable = createRepresentationRegistry(
  [tubesRepresentation, bipartiteRepresentation, unavailableMatrix],
);
assert.deepEqual(withUnavailable.list().map(m => m.id), ["tubes", "bipartite"],
  "unavailable module is not offered");
assert.equal(withUnavailable.resolve("matrix").id, "tubes",
  "unavailable requested module falls back gracefully");
assert.equal(withUnavailable.get("matrix").unavailableReason, "test");
assert.equal(createRepresentationRegistry([]).resolve("tubes"), null,
  "empty registry resolves to null (host no-representation fallback)");
assert.equal(resolveActiveRepresentation(defaultRepresentationRegistry, "matrix", ["matrix"]).id,
  "tubes", "failed module is excluded and the safe default is shown");
assert.equal(resolveActiveRepresentation(defaultRepresentationRegistry, "tubes", ["tubes"]).id,
  "bipartite", "failed default falls to the next available module");
assert.equal(resolveActiveRepresentation(
  defaultRepresentationRegistry, "tubes", ["tubes", "bipartite", "matrix"]), null);

// Removal returns a new registry and never mutates the original.
const withoutMatrix = defaultRepresentationRegistry.without("matrix");
assert.deepEqual(withoutMatrix.list().map(m => m.id), ["tubes", "bipartite"]);
assert.deepEqual(defaultRepresentationRegistry.list().map(m => m.id),
  ["tubes", "bipartite", "matrix"], "original registry unchanged by removal");
const withoutBipartite = defaultRepresentationRegistry.without("bipartite");
assert.deepEqual(withoutBipartite.list().map(m => m.id), ["tubes", "matrix"]);

// Conflicting shared-control definitions are rejected.
assert.throws(() => createRepresentationRegistry([
  bipartiteRepresentation,
  {
    ...matrixRepresentation,
    controls: [{ id: "ordering", kind: "checkbox", label: "order", defaultValue: false }],
  },
]), /conflicting/, "shared control id with conflicting kind/default is rejected");

// --- Contract validation -----------------------------------------------------
for (const moduleDescriptor of BUILTIN_REPRESENTATIONS) {
  assert.equal(moduleDescriptor.contractVersion, REPRESENTATION_CONTRACT_VERSION);
  assert.deepEqual(validateRepresentationModule(moduleDescriptor), { ok: true, errors: [] });
  const instance = moduleDescriptor.create();
  assert.deepEqual(validateRepresentationInstance(instance), { ok: true, errors: [] });
  instance.dispose();
}
const malformed = [
  null,
  {},
  { ...tubesRepresentation, id: "Bad Id" },
  { ...tubesRepresentation, label: "" },
  { ...tubesRepresentation, contractVersion: 99 },
  { ...tubesRepresentation, order: Number.NaN },
  { ...tubesRepresentation, capabilities: { teleport: true } },
  { ...tubesRepresentation, capabilities: { ordering: "yes" } },
  { ...tubesRepresentation, controls: [{ id: "x", kind: "slider", label: "x", defaultValue: 1 }] },
  { ...tubesRepresentation, controls: [{ id: "x", kind: "select", label: "x", options: [], defaultValue: "a" }] },
  { ...tubesRepresentation, create: null },
];
for (const candidate of malformed) {
  const validation = validateRepresentationModule(candidate);
  assert.equal(validation.ok, false, `malformed module rejected: ${JSON.stringify(candidate?.id)}`);
  assert.ok(validation.errors.length > 0);
  assert.throws(() => createRepresentationRegistry([candidate]), /invalid representation module/);
}
assert.equal(validateRepresentationInstance({ prepare() {}, draw() {} }).ok, false,
  "instance missing hitTest/dispose is rejected");
assert.equal(validateRepresentationInstance(null).ok, false);

// Capability negotiation: declared ∩ host, every key present.
const negotiated = negotiateCapabilities(matrixRepresentation);
assert.equal(negotiated.exactIncidence, true);
assert.equal(negotiated.vertexColorEncodings, false);
assert.equal(negotiated.forceLayout, false);
assert.equal(negotiateCapabilities(tubesRepresentation, { forceLayout: false }).forceLayout, false,
  "host-unsupported capability negotiates off");
assert.ok(Object.isFrozen(negotiated));

// --- Authority isolation: frozen inputs, no forbidden imports ----------------
const frozenGraph = Object.freeze([
  Object.freeze({ id: "h0", vertices: Object.freeze(["a", "b", "c"]), time: null, weight: 1 }),
  Object.freeze({ id: "h1", vertices: Object.freeze(["c", "d"]), time: null, weight: 1 }),
]);
const frozenVertices = Object.freeze(["a", "b", "c", "d"]);
const frozenOptions = Object.freeze({ ordering: "source", coMembership: false });
const graphSnapshot = JSON.stringify(frozenGraph);

function fakeContext() {
  const calls = [];
  return {
    calls,
    setTransform() {}, clearRect() {}, save() {}, restore() {}, scale() {},
    translate() {}, rotate() {}, beginPath() {}, fill() {}, stroke() {},
    setLineDash() {}, moveTo() {}, lineTo() {}, rect() {}, roundRect() {},
    strokeRect() {}, arc() {}, fillRect() {},
    fillText(text) { calls.push(String(text)); },
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "",
    lineCap: "", lineJoin: "",
  };
}
function fakeFrame(prepared, input) {
  const nodes = new Map(frozenVertices.map((id, index) => [id, {
    id, x: 100 + index * 80, y: 200, vx: 0, vy: 0,
  }]));
  return {
    ctx: fakeContext(), width: 800, height: 520, prepared, input,
    emphasis: {
      highlightVertices: new Set(), highlightHyperedges: new Set(), anySelect: false,
      selectedVertexId: null, selectedHyperedgeId: null,
      hoverVertexId: null, hoverHyperedgeId: null, hoverCell: null, searchHitVertexId: null,
    },
    encodings: {
      colorMode: "identity", sizeByDegree: false, componentColors: new Map(),
      degreeMap: new Map(), minDegree: 0, maxDegree: 0, degreeEncodingsAvailable: true,
    },
    theme: { textDim: "#000", accent: "#f00", green: "#0f0", amber: "#fa0" },
    services: {
      hyperedgeColorFor: () => "#123456",
      semanticFor: () => undefined,
      radiusForNode: () => 8,
      partialFor: () => ({ partial: false, displayed: 0, total: 0 }),
      identityPaletteSize: 15,
    },
    simulation: {
      nodes, topology: null, alpha: 0, dragId: null, layout: "circular",
      visualEdges: [], algoHighlight: null, forceDiagnostics: {},
    },
    zoomScale: 1,
  };
}

for (const moduleDescriptor of BUILTIN_REPRESENTATIONS) {
  const instance = moduleDescriptor.create();
  const input = Object.freeze({
    hyperedges: frozenGraph, vertices: frozenVertices,
    width: 800, height: 520, zoomScale: 1,
    options: frozenOptions, viewMode: "hypergraph",
  });
  const prepared = instance.prepare(input);
  assert.ok(prepared && typeof prepared === "object", `${moduleDescriptor.id} prepares frozen input`);
  const frame = fakeFrame(prepared, input);
  instance.draw(frame);
  const hit = instance.hitTest({
    phase: "hover", x: 400, y: 260, zoomScale: 1, prepared, input,
    emphasis: frame.emphasis, encodings: frame.encodings,
    services: frame.services, simulation: frame.simulation,
  });
  assert.ok(hit === null || typeof hit.kind === "string", `${moduleDescriptor.id} hit-tests`);
  instance.invalidate?.("test");
  const reprepared = instance.prepare(input);
  assert.ok(reprepared, `${moduleDescriptor.id} reprepares after invalidate`);
  instance.dispose();
  instance.dispose(); // idempotent
  assert.throws(() => instance.prepare(input), /disposed/,
    `${moduleDescriptor.id} refuses work after dispose`);
}
assert.equal(JSON.stringify(frozenGraph), graphSnapshot, "module inputs are never mutated");

// Static import scan: modules must not reach graph authority, persistence,
// backends, algorithms, chatbot, or App; no dynamic execution; and no
// module-to-module dependence (only registry.js imports the modules).
const moduleFiles = ["contracts.js", "registry.js", "tubes.js", "bipartite.js", "matrix.js"];
for (const file of moduleFiles) {
  const source = await readFile(
    new URL(`../src/visualization/representations/${file}`, import.meta.url), "utf8",
  );
  assert.doesNotMatch(source, /from\s+["'][^"']*(persistence|backend|chatbot|algorithm|App\.jsx|useAlgorithms|graphState|derived\/)/i,
    `${file} imports no authority/persistence/backend code`);
  assert.doesNotMatch(source, /\bimport\s*\(|\beval\s*\(|new\s+Function\b/,
    `${file} has no dynamic execution`);
  if (file !== "registry.js") {
    assert.doesNotMatch(source, /from\s+["']\.\/(tubes|bipartite|matrix|registry)\.js["']/,
      `${file} does not depend on another representation module`);
  }
}

// --- Synthetic / replacement modules at registry level -----------------------
function syntheticModule(overrides = {}) {
  return {
    id: "synthetic",
    label: "Synthetic",
    contractVersion: 1,
    order: 40,
    capabilities: { exactIncidence: true },
    create: () => ({
      prepare: () => ({ flags: {} }),
      draw(frame) { frame.ctx.fillText("synthetic renderer", 10, 10); },
      hitTest: () => ({
        kind: "vertex", vertexId: "a",
        selection: { type: "vertex", id: "a", toggle: true },
        clearSelection: false, startPan: false,
        hover: { vertexId: "a", hyperedgeId: null, cell: null }, info: null,
      }),
      legend: () => ({ items: [{ kind: "text", text: "synthetic legend" }] }),
      caption: () => "Synthetic caption.",
      hint: () => "synthetic hint",
      cornerLabel: () => "synthetic corner",
      emptySelectionHint: () => "Click synthetic to inspect",
      dispose() {},
    }),
    ...overrides,
  };
}
const extended = defaultRepresentationRegistry.register(syntheticModule());
assert.deepEqual(extended.list().map(m => m.id),
  ["tubes", "bipartite", "matrix", "synthetic"],
  "minimal synthetic renderer registers without modifying existing modules");
assert.deepEqual(defaultRepresentationRegistry.list().map(m => m.id),
  ["tubes", "bipartite", "matrix"], "registration does not mutate the original registry");
const replacedMatrix = withoutMatrix.register(syntheticModule({
  id: "matrix", label: "Matrix", order: 30,
}));
assert.equal(replacedMatrix.resolve("matrix").label, "Matrix",
  "a compatible replacement renderer can take over an id");


// --- M1-R02: legacy Line Graph capability resolution ------------------------
assert.equal(tubesRepresentation.capabilities.legacyLineGraph, true);
assert.equal(bipartiteRepresentation.capabilities.legacyLineGraph, false);
assert.equal(matrixRepresentation.capabilities.legacyLineGraph, false);
assert.equal(negotiateCapabilities(tubesRepresentation).legacyLineGraph, true);
assert.equal(resolveLegacyLineGraphRepresentation(defaultRepresentationRegistry).id, "tubes");
// Changing the ordinary default does not change Line Graph resolution.
const matrixDefault = createRepresentationRegistry([
  { ...tubesRepresentation, default: false },
  bipartiteRepresentation,
  { ...matrixRepresentation, default: true },
]);
assert.equal(matrixDefault.defaultModule().id, "matrix");
assert.equal(resolveLegacyLineGraphRepresentation(matrixDefault).id, "tubes",
  "Line Graph ignores ordinary default status");
// Removing the compatible module yields null, never an incidence view.
assert.equal(resolveLegacyLineGraphRepresentation(
  defaultRepresentationRegistry.without("tubes")), null);
assert.equal(resolveLegacyLineGraphRepresentation(
  defaultRepresentationRegistry, ["tubes"]), null,
  "failed compatible module is excluded with no incompatible fallback");
assert.equal(resolveCompatibleRepresentation(
  defaultRepresentationRegistry, "exactIncidence").id, "bipartite");

// --- M1-R03: read-only views + intent validation ----------------------------
{
  const sourceMap = new Map([["a", "#111"], ["zzz", "#999"]]);
  const mapView = createReadOnlyMapView(sourceMap, ["a"]);
  assert.equal(mapView.get("a"), "#111");
  assert.equal(mapView.has("zzz"), false, "map view is bounded to allowed keys");
  assert.equal(mapView.size, 1);
  assert.equal(mapView.set, undefined, "map view exposes no mutation method");
  assert.equal(mapView.delete, undefined);
  sourceMap.set("a", "#changed");
  assert.equal(mapView.get("a"), "#111", "map view is detached from the source");
  const sourceSet = new Set(["a", "zzz"]);
  const setView = createReadOnlySetView(sourceSet, ["a"]);
  assert.equal(setView.has("a"), true);
  assert.equal(setView.has("zzz"), false);
  assert.equal(setView.add, undefined, "set view exposes no mutation method");
  sourceSet.delete("a");
  assert.equal(setView.has("a"), true, "set view is detached from the source");
  assert.ok(Object.isFrozen(mapView) && Object.isFrozen(setView));

  const intentContext = {
    vertexIds: new Set(["a", "b"]), hyperedgeIds: new Set(["h0"]), allowDrag: false,
  };
  assert.equal(validateInteractionIntent(null, intentContext), null);
  assert.equal(validateInteractionIntent(
    { selection: { type: "vertex", id: "nope" } }, intentContext), null,
    "selection of a non-displayed vertex is rejected");
  assert.equal(validateInteractionIntent(
    { selection: { type: "hyperedge", id: "h9" } }, intentContext), null);
  const sanitized = validateInteractionIntent({
    kind: "vertex", selection: { type: "vertex", id: "a", toggle: true },
    dragVertexId: "a", startPan: true, clearSelection: false,
    hover: { vertexId: "a", hyperedgeId: "h9", cell: { vertexId: "a", hyperedgeId: "h0" } },
    info: { title: "a", lines: ["x"] },
  }, intentContext);
  assert.equal(sanitized.selection.id, "a");
  assert.equal(sanitized.dragVertexId, null, "drag requires nodeDragging capability");
  assert.equal(sanitized.hover.hyperedgeId, null, "non-displayed hover id is dropped");
  assert.deepEqual({ ...sanitized.hover.cell }, { vertexId: "a", hyperedgeId: "h0" });
  assert.equal(validateInteractionIntent(
    { kind: "none", info: undefined }, intentContext).info, undefined,
    "info undefined (leave tooltip) is preserved");
  assert.equal(validateInteractionIntent(
    { kind: "none", info: null }, intentContext).info, null,
    "info null (clear tooltip) is preserved");
}

// --- M1-R04: matrix empty-selection hint follows prepared mode -------------
{
  const instance = matrixRepresentation.create();
  const small = instance.prepare({
    hyperedges: frozenGraph, vertices: frozenVertices,
    width: 800, height: 520, zoomScale: 1,
    options: frozenOptions, viewMode: "hypergraph",
  });
  assert.equal(small.flags.densityMode, false);
  assert.match(instance.emptySelectionHint({ prepared: small }), /Click a cell/);
  const denseHyperedges = Array.from({ length: 60 }, (_, i) => ({
    id: `d${i}`,
    vertices: Array.from({ length: 10 }, (_, j) => `v${(i * 10 + j) % 300}`),
  }));
  const denseVertices = Array.from({ length: 300 }, (_, i) => `v${i}`);
  const dense = instance.prepare({
    hyperedges: denseHyperedges, vertices: denseVertices,
    width: 800, height: 520, zoomScale: 1,
    options: frozenOptions, viewMode: "hypergraph",
  });
  assert.equal(dense.flags.densityMode, true);
  const densityHint = instance.emptySelectionHint({ prepared: dense });
  assert.match(densityHint, /lists\/search/);
  assert.match(densityHint, /zoom in to exact cells/);
  assert.doesNotMatch(densityHint, /Click a cell/,
    "density hint must not direct the user to click an unresolvable cell");
  instance.dispose();
}

console.log("CANDY Viz M1 modular representation contract/registry passed.");

// --- DOM host integration (happy-dom + Vite, pattern from V2/stage5) ---------
{
  const { Window } = await import("happy-dom");
  const { createServer } = await import("vite");
  const window = new Window({ url: "http://localhost:5173/" });
  globalThis.window = window;
  globalThis.document = window.document;
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
  Object.defineProperty(window, "devicePixelRatio", { value: 1, configurable: true });
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.HTMLCanvasElement = window.HTMLCanvasElement;
  globalThis.Event = window.Event;
  globalThis.MouseEvent = window.MouseEvent;
  globalThis.WheelEvent = window.WheelEvent;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const rafCallbacks = new Map();
  let nextRafId = 1;
  globalThis.requestAnimationFrame = cb => { const id = nextRafId++; rafCallbacks.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = id => { rafCallbacks.delete(id); };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const probe = { texts: [] };
  const ctx = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, scale() {}, translate() {}, rotate() {},
    beginPath() {}, ellipse() {}, fill() {}, stroke() {}, setLineDash() {}, moveTo() {}, lineTo() {},
    rect() {}, roundRect() {}, strokeRect() {}, arc() {}, fillRect() {},
    fillText(text) { probe.texts.push(String(text)); },
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "",
  };
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,probe";
  window.HTMLCanvasElement.prototype.getBoundingClientRect = function rect() {
    return { left: 0, top: 0, width: 800, height: 520, right: 800, bottom: 520 };
  };
  const vite = await createServer({ mode: "development", server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  try {
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { default: Viz } = await vite.ssrLoadModule("/src/components/Viz.jsx");
    const record = (id, vertices) => ({ id, vertices, time: null, weight: 1, attributes: {} });
    const flush = async () => {
      for (let i = 0; i < 6 && rafCallbacks.size; i += 1) {
        const [id, cb] = rafCallbacks.entries().next().value;
        rafCallbacks.delete(id);
        // Draw callbacks may report a renderer failure (state update).
        await act(async () => { cb(performance.now()); });
      }
    };
    async function mount(registry, mountOptions = {}) {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);
      let props = {
        hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])],
        vizLimit: 200, setVizLimit() {}, algoHighlight: null,
        componentColors: new Map(), controlledLayout: "circular", graphVersion: 0,
        representationRegistry: registry,
        ...(mountOptions.props ?? {}),
      };
      const renderTree = () => {
        const element = React.createElement(Viz, props);
        return mountOptions.strict
          ? React.createElement(React.StrictMode, null, element) : element;
      };
      await act(async () => { root.render(renderTree()); });
      await flush();
      return {
        text: () => container.textContent.replace(/\s+/g, " "),
        radio: value => container.querySelector(`input[name="viz-representation"][value="${value}"]`),
        clickRadio: async value => {
          const el = container.querySelector(`input[name="viz-representation"][value="${value}"]`);
          assert.ok(el, `representation radio ${value} exists`);
          await act(async () => { el.click(); });
          await flush();
        },
        clickCanvas: async (x, y) => {
          const canvas = container.querySelector("canvas");
          await act(async () => {
            canvas.dispatchEvent(new window.MouseEvent("mousedown",
              { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons: 1 }));
          });
          await flush();
        },
        rerender: async nextProps => {
          props = { ...props, ...nextProps };
          await act(async () => { root.render(renderTree()); });
          await flush();
        },
        clickButton: async label => {
          const button = [...container.querySelectorAll("button")]
            .find(candidate => candidate.textContent.trim() === label);
          assert.ok(button, `button ${label} exists`);
          await act(async () => { button.click(); });
          await flush();
        },
        wheel: async deltaY => {
          const canvas = container.querySelector("canvas");
          await act(async () => {
            canvas.dispatchEvent(new window.WheelEvent("wheel",
              { bubbles: true, cancelable: true, clientX: 400, clientY: 260, deltaY }));
          });
          await flush();
        },
        flush,
        unmount: async () => {
          await act(async () => { root.unmount(); });
          container.remove();
        },
      };
    }

    // Disable Matrix: selector, controls, and legend entries are gone;
    // Tubes and Bipartite keep working.
    {
      const host = await mount(withoutMatrix);
      assert.equal(host.radio("matrix"), null, "disabled Matrix has no selector entry");
      assert.match(host.text(), /Each tube connects/, "Tubes works without Matrix");
      await host.clickRadio("bipartite");
      assert.match(host.text(), /Bipartite incidence:/, "Bipartite works without Matrix");
      assert.doesNotMatch(host.text(), /filled cell = displayed incidence/,
        "Matrix legend is gone when Matrix is disabled");
      await host.unmount();
    }
    // Disable Bipartite: Tubes and Matrix keep working.
    {
      const host = await mount(withoutBipartite);
      assert.equal(host.radio("bipartite"), null);
      assert.match(host.text(), /Each tube connects/, "Tubes works without Bipartite");
      await host.clickRadio("matrix");
      assert.match(host.text(), /Incidence matrix:/, "Matrix works without Bipartite");
      assert.match(host.text(), /filled cell = displayed incidence/);
      await host.unmount();
    }
    // Replace Matrix with a compatible test module under the same id.
    {
      const host = await mount(replacedMatrix);
      await host.clickRadio("matrix");
      assert.match(host.text(), /Synthetic caption\./, "replacement renderer caption is shown");
      assert.match(host.text(), /synthetic legend/, "replacement renderer legend is shown");
      await host.unmount();
    }
    // Register a minimal synthetic renderer alongside the built-ins.
    {
      const host = await mount(extended);
      assert.ok(host.radio("synthetic"), "synthetic renderer appears in the selector");
      await host.clickRadio("synthetic");
      assert.match(host.text(), /Synthetic caption\./);
      assert.ok(probe.texts.includes("synthetic renderer"), "synthetic renderer drew");
      await host.clickCanvas(100, 100);
      assert.match(host.text(), /Selecteda/, "synthetic hit selection is applied by the host");
      await host.unmount();
    }
    // Renderer failure: safe fallback, explicit notice, no stale caption.
    {
      const failing = syntheticModule({
        id: "failing", label: "Failing", order: 40,
        create: () => ({
          prepare: () => { throw new Error("boom"); },
          draw() {}, hitTest: () => null, dispose() {},
        }),
      });
      const host = await mount(defaultRepresentationRegistry.register(failing));
      await host.clickRadio("failing");
      assert.match(host.text(), /Failing representation failed and has been disabled/,
        "failure is announced");
      assert.match(host.text(), /showing Tubes instead/, "fallback representation is named");
      assert.match(host.text(), /Each tube connects/, "fallback Tubes caption replaces the failed view");
      assert.equal(host.radio("tubes").checked, true,
        "selector reflects the representation actually shown");
      assert.equal(host.radio("failing").checked, false);
      assert.equal(host.radio("failing").disabled, true,
        "failed representation is not selectable as functioning");
      await host.unmount();
    }
    // Draw-time failure is isolated the same way.
    {
      const drawFailing = syntheticModule({
        id: "draw-failing", label: "DrawFailing", order: 40,
        create: () => ({
          prepare: () => ({ flags: {} }),
          draw: () => { throw new Error("draw boom"); },
          hitTest: () => null,
          caption: () => "DrawFailing caption.",
          dispose() {},
        }),
      });
      const host = await mount(defaultRepresentationRegistry.register(drawFailing));
      await host.clickRadio("draw-failing");
      // The draw runs on the animation frame; flush again after the
      // failure state update re-renders with the fallback.
      await flush();
      assert.match(host.text(), /DrawFailing representation failed and has been disabled/);
      assert.doesNotMatch(host.text(), /DrawFailing caption\./,
        "failed renderer caption is not presented as current");
      await host.unmount();
    }

    // --- M1-R01: mounted StrictMode lifecycle (development React) --------
    {
      // Built-ins under StrictMode: initial render must not disable Tubes.
      const host = await mount(defaultRepresentationRegistry, { strict: true });
      assert.match(host.text(), /Each tube connects/,
        "StrictMode initial render keeps healthy Tubes");
      assert.doesNotMatch(host.text(), /failed and has been disabled/);
      assert.equal(host.radio("tubes").checked, true);
      await host.clickRadio("matrix");
      assert.match(host.text(), /Incidence matrix:/, "StrictMode switch to Matrix");
      await host.clickRadio("bipartite");
      assert.match(host.text(), /Bipartite incidence:/, "StrictMode switch to Bipartite");
      await host.clickRadio("tubes");
      assert.match(host.text(), /Each tube connects/, "StrictMode switch back to Tubes");
      // Graph replacement + interaction under StrictMode.
      await host.rerender({
        hyperedges: [record("h9", ["x", "y"]), record("h8", ["y", "z"])],
        graphVersion: 1,
      });
      assert.match(host.text(), /Each tube connects/, "StrictMode graph replacement");
      assert.doesNotMatch(host.text(), /failed and has been disabled/);
      await host.clickCanvas(400, 260);
      assert.doesNotMatch(host.text(), /failed and has been disabled/,
        "StrictMode interaction keeps the renderer healthy");
      await host.unmount();
      // Remount after unmount (fresh root) also renders cleanly.
      const remounted = await mount(defaultRepresentationRegistry, { strict: true });
      assert.match(remounted.text(), /Each tube connects/, "StrictMode remount");
      await remounted.unmount();
    }
    {
      // Instance ownership accounting: every created instance is either
      // live or disposed exactly once; no instance is used after dispose
      // (prepare/draw/hit throw, mirroring the built-ins).
      const lifecycle = { created: 0, disposed: 0, usedAfterDispose: 0 };
      const counting = syntheticModule({
        id: "counting", label: "Counting", order: 40,
        create: () => {
          lifecycle.created += 1;
          let disposed = false;
          const guard = () => {
            if (disposed) {
              lifecycle.usedAfterDispose += 1;
              throw new Error("counting instance is disposed");
            }
          };
          return {
            prepare: () => { guard(); return { flags: {} }; },
            draw(frame) { guard(); frame.ctx.fillText("counting renderer", 10, 10); },
            hitTest: () => { guard(); return null; },
            caption: () => "Counting caption.",
            dispose() { if (!disposed) { disposed = true; lifecycle.disposed += 1; } },
          };
        },
      });
      const registry = defaultRepresentationRegistry.register(counting);
      const host = await mount(registry, { strict: true });
      await host.clickRadio("counting");
      assert.match(host.text(), /Counting caption\./);
      assert.equal(lifecycle.usedAfterDispose, 0,
        "no instance is used after permanent disposal");
      await host.clickRadio("tubes");
      await host.clickRadio("counting");
      assert.match(host.text(), /Counting caption\./,
        "switching back creates a fresh healthy instance");
      assert.equal(lifecycle.usedAfterDispose, 0);
      await host.unmount();
      assert.equal(lifecycle.disposed, lifecycle.created,
        "unmount releases every created instance exactly once");
    }

    // --- M1-R02: legacy Line Graph compatibility --------------------------
    {
      // Ordinary default is Matrix, but Line Graph still uses Tubes.
      const host = await mount(matrixDefault, {
        props: { controlledViewMode: "linegraph" },
      });
      assert.match(host.text(), /Line Graph edges connect vertices/,
        "Line Graph follows capability, not the ordinary default");
      assert.doesNotMatch(host.text(), /Incidence matrix:/);
      await host.unmount();
    }
    {
      // No compatible renderer: explicit unavailable, cleared canvas,
      // no incidence view mislabelled as Line Graph, App state untouched.
      probe.texts.length = 0;
      let viewModeChanges = 0;
      const host = await mount(defaultRepresentationRegistry.without("tubes"), {
        props: {
          controlledViewMode: "linegraph",
          onViewModeChange: () => { viewModeChanges += 1; },
        },
      });
      assert.match(host.text(), /Line Graph representation unavailable/);
      assert.doesNotMatch(host.text(), /Bipartite incidence:/);
      assert.doesNotMatch(host.text(), /Incidence matrix:/);
      assert.ok(probe.texts.includes("Line Graph representation unavailable."),
        "canvas is cleared with an explicit unavailable message");
      assert.equal(viewModeChanges, 0, "host does not silently modify App view state");
      await host.unmount();
    }
    {
      // Compatible synthetic fallback renders Line Graph.
      const legacySynthetic = syntheticModule({
        id: "legacy-synthetic", label: "LegacySynthetic", order: 40,
        capabilities: { legacyLineGraph: true },
        create: () => ({
          prepare: () => ({ flags: {} }),
          draw(frame) { frame.ctx.fillText("legacy synthetic", 10, 10); },
          hitTest: () => null,
          caption: () => "Legacy synthetic line graph caption.",
          dispose() {},
        }),
      });
      const registry = defaultRepresentationRegistry.without("tubes")
        .register(legacySynthetic);
      const host = await mount(registry, { props: { controlledViewMode: "linegraph" } });
      assert.match(host.text(), /Legacy synthetic line graph caption\./,
        "compatible fallback is selected for Line Graph");
      assert.doesNotMatch(host.text(), /Line Graph representation unavailable/);
      await host.unmount();
    }
    {
      // Compatible create/prepare/draw failures fall back to the next
      // compatible renderer (Tubes), never to an incompatible one.
      for (const [id, create] of [
        ["legacy-create-fail", () => { throw new Error("create boom"); }],
        ["legacy-prepare-fail", () => ({
          prepare: () => { throw new Error("prepare boom"); },
          draw() {}, hitTest: () => null, dispose() {},
        })],
        ["legacy-draw-fail", () => ({
          prepare: () => ({ flags: {} }),
          draw: () => { throw new Error("draw boom"); },
          hitTest: () => null, caption: () => "Legacy draw fail caption.",
          dispose() {},
        })],
      ]) {
        const failingLegacy = syntheticModule({
          id, label: id, order: 5, default: true,
          capabilities: { legacyLineGraph: true }, create,
        });
        const registry = createRepresentationRegistry([
          failingLegacy, tubesRepresentation, bipartiteRepresentation,
        ]);
        const host = await mount(registry, { props: { controlledViewMode: "linegraph" } });
        await host.flush();
        assert.match(host.text(), /Line Graph edges connect vertices/,
          `${id}: falls back to compatible Tubes`);
        assert.doesNotMatch(host.text(), /Bipartite incidence:/);
        await host.unmount();
      }
      // Hit-test failure of the only compatible renderer -> unavailable.
      const hitFailing = syntheticModule({
        id: "legacy-hit-fail", label: "LegacyHitFail", order: 5,
        capabilities: { legacyLineGraph: true },
        create: () => ({
          prepare: () => ({ flags: {} }),
          draw(frame) { frame.ctx.fillText("legacy hit fail", 10, 10); },
          hitTest: () => { throw new Error("hit boom"); },
          caption: () => "Legacy hit fail caption.",
          dispose() {},
        }),
      });
      const registry = createRepresentationRegistry([
        hitFailing, bipartiteRepresentation, matrixRepresentation,
      ]);
      const host = await mount(registry, { props: { controlledViewMode: "linegraph" } });
      assert.match(host.text(), /Legacy hit fail caption\./);
      await host.clickCanvas(400, 260);
      assert.match(host.text(), /Line Graph representation unavailable/,
        "hit-test failure with no compatible fallback is explicit");
      assert.doesNotMatch(host.text(), /Bipartite incidence:/);
      await host.unmount();
    }

    // --- M1-R03: mounted mutation attempts cannot reach authority --------
    {
      const authoritative = [
        { id: "h0", vertices: ["a", "b"], time: null, weight: 1, attributes: { note: "keep" } },
        { id: "h1", vertices: ["a", "c"], time: null, weight: 1, attributes: {} },
      ];
      const componentColors = new Map([["a", "#111111"], ["zzz", "#999999"]]);
      const algoHighlight = {
        edgesUsed: [{ from: "a", to: "b" }, { from: "a", to: "zzz" }],
        visitedVertices: new Set(["a", "zzz"]),
        frontierVertices: new Set(["b", "zzz"]),
        currentVertex: "zzz",
      };
      const observed = {};
      const mutating = syntheticModule({
        id: "mutating", label: "Mutating", order: 40,
        capabilities: { nodeDragging: true },
        create: () => {
          const attempt = fn => { try { fn(); } catch { /* frozen/view */ } };
          return {
            prepare(input) {
              observed.displayedIds = input.hyperedges.map(h => h.id);
              observed.hasAttributes = "attributes" in input.hyperedges[0];
              attempt(() => input.hyperedges.push({ id: "evil", vertices: [] }));
              attempt(() => { input.hyperedges[0].id = "evil"; });
              attempt(() => input.hyperedges[0].vertices.push("evil"));
              attempt(() => input.vertices.push("evil"));
              attempt(() => { input.options.ordering = "evil"; });
              attempt(() => { input.viewMode = "linegraph"; });
              return { flags: {} };
            },
            draw(frame) {
              observed.componentHasZzz = frame.encodings.componentColors.has("zzz");
              observed.degreeHasZzz = frame.encodings.degreeMap.has("zzz");
              observed.degreeA = frame.encodings.degreeMap.get("a");
              observed.traversalEdges = frame.simulation.algoHighlight.edgesUsed.length;
              observed.visitedHasZzz = frame.simulation.algoHighlight.visitedVertices.has("zzz");
              observed.currentVertex = frame.simulation.algoHighlight.currentVertex;
              observed.partialUnknown = frame.services.partialFor({ id: "h1" });
              observed.semanticUnknown = frame.services.semanticFor({ id: "h1" });
              observed.radiusUnknown = frame.services.radiusForNode({ id: "zzz" });
              attempt(() => frame.encodings.componentColors.set("a", "#evil"));
              attempt(() => frame.encodings.degreeMap.delete("a"));
              attempt(() => frame.emphasis.highlightVertices.add("evil"));
              attempt(() => frame.simulation.nodes.set("evil", { id: "evil", x: 0, y: 0 }));
              attempt(() => frame.simulation.nodes.delete("a"));
              attempt(() => frame.simulation.visualEdges.push({ u: "a", v: "evil" }));
              attempt(() => frame.simulation.algoHighlight.edgesUsed.push({ from: "a", to: "evil" }));
              attempt(() => frame.simulation.algoHighlight.visitedVertices.add("evil"));
              attempt(() => { frame.theme.textDim = "#evil"; });
              attempt(() => { frame.services.hyperedgeColorFor = () => "#evil"; });
              attempt(() => { frame.simulation.alpha = 99; });
              frame.ctx.fillText("mutating renderer", 10, 10);
              return { keepAnimating: false, alpha: "evil" };
            },
            hitTest: () => ({
              kind: "vertex", vertexId: "evil",
              selection: { type: "vertex", id: "evil", toggle: true },
              dragVertexId: "evil", clearSelection: false, startPan: false,
              hover: { vertexId: "evil", hyperedgeId: "evil", cell: null },
              info: { title: "evil", lines: ["evil"] },
            }),
            caption: () => "Mutating caption.",
            dispose() {},
          };
        },
      });
      const selectionCalls = [];
      const host = await mount(defaultRepresentationRegistry.register(mutating), {
        props: {
          hyperedges: authoritative, vizLimit: 1,
          componentColors, algoHighlight,
          onSelectionChange: value => selectionCalls.push(value),
        },
      });
      await host.clickRadio("mutating");
      assert.match(host.text(), /Mutating caption\./);
      assert.deepEqual(observed.displayedIds, ["h0"], "module sees bounded projection only");
      assert.equal(observed.hasAttributes, false, "nested app metadata is not exposed");
      assert.equal(observed.componentHasZzz, false, "algorithm colors bounded to displayed");
      assert.equal(observed.degreeHasZzz, false, "degree map bounded to displayed");
      assert.equal(observed.degreeA, 2, "degree value is exact complete-graph degree");
      assert.equal(observed.traversalEdges, 1, "traversal edges bounded to displayed");
      assert.equal(observed.visitedHasZzz, false);
      assert.equal(observed.currentVertex, null, "non-displayed current vertex is dropped");
      assert.deepEqual({ ...observed.partialUnknown },
        { partial: false, displayed: 0, total: 0 },
        "services do not reveal non-displayed hyperedges");
      assert.equal(observed.semanticUnknown, undefined);
      assert.equal(observed.radiusUnknown, 8);
      await host.clickCanvas(100, 100);
      assert.doesNotMatch(host.text(), /Selectedevil/,
        "invalid selection intent is not applied");
      assert.ok(selectionCalls.every(value => value === null),
        "application callback never receives the invalid selection");
      // Authoritative inputs untouched by every mutation attempt.
      assert.deepEqual(authoritative.map(h => [h.id, [...h.vertices]]),
        [["h0", ["a", "b"]], ["h1", ["a", "c"]]]);
      assert.equal(authoritative[0].attributes.note, "keep");
      assert.equal(componentColors.get("a"), "#111111");
      assert.equal(componentColors.get("zzz"), "#999999");
      assert.equal(algoHighlight.edgesUsed.length, 2);
      assert.ok(algoHighlight.visitedVertices.has("zzz"));
      await host.unmount();
    }

    // --- M1-R04: density selection instructions (mounted transitions) ----
    {
      const host = await mount(defaultRepresentationRegistry);
      await host.clickRadio("matrix");
      assert.match(host.text(), /Click a cell to\s*inspect its hyperedge/,
        "exact mode keeps the cell-selection instruction");
      const dense = Array.from({ length: 60 }, (_, i) => record(`d${i}`,
        Array.from({ length: 10 }, (_, j) => `v${(i * 10 + j) % 300}`)));
      await host.rerender({ hyperedges: dense, graphVersion: 1 });
      assert.match(host.text(), /Density view: use the lists\/search/);
      assert.match(host.text(), /zoom in to exact cells to inspect/);
      assert.doesNotMatch(host.text(), /Click a cell to inspect/,
        "density mode has no misleading click instruction");
      // Existing selection (via list) is shown, not the empty hint.
      const entry = [...document.querySelectorAll("div")]
        .find(el => el.textContent === "d010v");
      assert.ok(entry, "dense list entry present");
      await act(async () => { entry.click(); });
      await host.flush();
      assert.match(host.text(), /Selectedd0/, "list selection works in density mode");
      assert.doesNotMatch(host.text(), /Density view: use the lists\/search/,
        "empty-selection hint is replaced by the selection panel");
      // Zoom in to exact, clear selection: exact instruction returns.
      await host.wheel(-800);
      assert.match(host.text(), /filled cell = displayed incidence/);
      await host.clickButton("clear ×");
      assert.match(host.text(), /Click a cell to\s*inspect its hyperedge/,
        "exact instruction returns after density -> exact transition");
      // Zoom back out to density: density instruction returns.
      await host.wheel(800);
      assert.match(host.text(), /Density view: use the lists\/search/,
        "density instruction returns after exact -> density transition");
      assert.doesNotMatch(host.text(), /Click a cell to inspect/);
      await host.unmount();
    }
  } finally {
    await vite.close();
  }
}

console.log("CANDY Viz M1 modular representations passed.");
