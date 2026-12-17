import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { createServer } from "vite";

const window = new Window({ url: "http://127.0.0.1:5173" });
Object.assign(globalThis, {
  window, document: window.document, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true,
});
Object.defineProperty(globalThis, "navigator", { configurable: true, value: window.navigator });
const vite = await createServer({
  server: { middlewareMode: true, ws: false, watch: { ignored: ["**/artifacts/**"] } },
  appType: "custom", logLevel: "error",
});
const cases = [];
const restoreInstrumentation = [];
let root;
let act;

try {
  const { createElement: h, StrictMode, useLayoutEffect, act: reactAct } = await import("react");
  act = reactAct;
  const { createRoot } = await import("react-dom/client");
  const { default: Comparison } = await vite.ssrLoadModule("/src/components/AnalysisHistoryComparison.jsx");
  const { default: Panel } = await vite.ssrLoadModule("/src/components/AnalysisHistoryPanel.jsx");
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);

  // Supplied snapshots, storage and action signals are doubles. No native browser or database is used.
  const projectA = "00000000-0000-4000-8000-000000000001";
  const projectB = "00000000-0000-4000-8000-000000000002";
  const completedAt = "2026-11-15T18:00:00.000Z";
  const inputDigest = "1".repeat(64);
  function degree(id, hash, { origin = "LOCAL", preview = false, summary = {}, owner = projectA } = {}) {
    return Object.freeze({
      recordId: "00000000-0000-4000-8000-" + id.toString().padStart(12, "0"),
      sha256: hash.repeat(64), projectId: owner,
      schemaVersion: 1, status: "completed", analysisType: "CPU_ALGORITHM", algorithm: "degree_distribution",
      label: "Degree Distribution", completedAt,
      execution: Object.freeze({ backend: "CPU" }),
      provenance: Object.freeze({ origin }),
      input: Object.freeze({ graphVersion: id, preview, contentSha256: inputDigest }),
      payload: Object.freeze({ schemaVersion: 1, kind: "CPU_OUTCOME", data: Object.freeze({
        algorithm: "degree_distribution", totalVertices: 2, min: 0, max: 2, avg: 0.12345678912345678, ...summary,
      }) }),
    });
  }

  const a = degree(11, "a", { summary: { totalVertices: 0, min: 0, max: 0, avg: 0 } });
  const b = degree(12, "b", { origin: "IMPORTED", preview: true });
  const c = degree(13, "c");
  const traversal = { ...degree(14, "d"), label: "Breadth-First Search", algorithm: "bfs" };
  const retained = Object.freeze([a, b, c, traversal]);
  const initial = { projectId: projectA, status: "ready", records: retained, visibleRows: retained };

  const section = () => host.querySelector(".analysis-history__comparison");
  const selectors = () => [...section().querySelectorAll("select")];
  const table = () => section().querySelector("table");
  const statusText = () => section().querySelector('[role="status"]').textContent;
  const button = name => [...host.querySelectorAll("button")].find(node => node.textContent.trim() === name);
  const search = () => host.querySelector('input[type="search"]');
  const details = () => host.querySelector('article[aria-label="Historical analysis result"]');
  const idFor = record => JSON.stringify([record.recordId, record.sha256]);
  const options = () => [...selectors()[0].options].slice(1).map(option => option.value);
  const values = () => selectors().map(node => node.value);
  const bodyRows = () => [...table().querySelectorAll("tbody tr")];
  const valuesFor = label => [...bodyRows().find(row => row.querySelector("th").textContent === label).querySelectorAll("td")]
    .map(cell => cell.textContent);
  const snapshot = () => ({ output: Boolean(table()), choices: values() });

  function CommitProbe({ children, commits }) {
    useLayoutEffect(() => { if (commits) commits.push(snapshot()); });
    return children;
  }

  async function mount(element, commits) {
    await act(async () => root.render(h(StrictMode, null, h(CommitProbe, { commits }, element))));
  }

  function render(overrides = {}, commits) {
    return mount(h(Comparison, { ...initial, ...overrides }), commits);
  }

  async function select(node, value) {
    assert(node);
    await act(async () => {
      node.value = value;
      node.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  }

  async function click(node) {
    assert(node);
    await act(async () => node.click());
  }

  async function typeQuery(value) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(search(), value);
      search().dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  }

  async function choosePair(first = a, second = b) {
    await select(selectors()[0], idFor(first));
    assert.equal(table(), null);
    await select(selectors()[1], idFor(second));
    assert(table());
  }

  function assertCleared() {
    assert.equal(table(), null);
    assert(values().every(value => value === ""));
  }

  async function resetRoot() {
    await act(async () => root.unmount());
    root = createRoot(host);
  }

  async function run(name, check) {
    try {
      await check();
      cases.push(name);
    } catch (error) {
      console.error("Scope 8E mounted case failed:", name);
      throw error;
    }
  }

  function attachProperty(target, key, descriptor) {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, ...descriptor });
    restoreInstrumentation.push(() => {
      if (previous) Object.defineProperty(target, key, previous);
      else delete target[key];
    });
  }

  const effects = [];
  const fakeIdb = {
    open: name => {
      effects.push(["storage-open", name]);
      return { put: value => effects.push(["storage-write", value]) };
    },
  };
  const fakeFetch = async url => {
    effects.push(["network", url]);
    return new Response(null, { status: 204 });
  };
  for (const target of [window, globalThis]) {
    attachProperty(target, "indexedDB", { get: () => { effects.push(["storage-access"]); return fakeIdb; } });
    attachProperty(target, "fetch", { value: fakeFetch });
    for (const kind of ["localStorage", "sessionStorage"]) {
      attachProperty(target, kind, { get: () => { effects.push([kind]); return {}; } });
    }
  }

  const coordinator = {
    review: async command => { effects.push(["review", command]); return { command, projectId: projectA }; },
    commitReview: async review => {
      effects.push(["commit", review]);
      globalThis.indexedDB.open("history-test-control").put(review.command.kind);
    },
  };
  const history = { ...initial, inputDigest, coordinator, message: "History available." };
  const actions = {
    confirm: async request => { effects.push(["confirm", request.title]); return true; },
    onRerun: async record => {
      effects.push(["rerun", record]);
      await fetch("/analysis-test-control");
    },
  };
  const renderPanel = (patch = {}, commits) => mount(h(Panel, { history: { ...history, ...patch }, ...actions }), commits);

  await run("eligibility requires owner, ready status and membership by full identity", async () => {
    await render();
    assert.deepEqual(options(), [a, b, c].map(idFor));
    assert.deepEqual(values(), ["", ""]);
    assert.equal(table(), null);
    for (const overrides of [
      { records: [], visibleRows: [] }, { records: [a], visibleRows: [a] },
      { projectId: null }, { projectId: "" }, { projectId: projectB },
      { status: "loading" }, { records: {} }, { visibleRows: null },
    ]) {
      await render(overrides);
      assert.equal(selectors().length, 0);
      assert.match(statusText(), /needs two|not ready/);
      assertCleared();
    }
    await render({ records: [a, b], visibleRows: [a, c] });
    assert.equal(selectors().length, 0);
    await render({ visibleRows: [a, { ...b, sha256: "f".repeat(64) }] });
    assert.equal(selectors().length, 0);
    await render({ visibleRows: [a, { ...b, projectId: projectB }] });
    assert.equal(selectors().length, 0);
  });

  await run("invalid family, backend, schema, payload, completion and scalars fail closed", async () => {
    for (const rejected of [
      { ...b, projectId: projectB }, { ...b, schemaVersion: 2 }, { ...b, status: "running" },
      { ...b, analysisType: "HYPERGRAPH_MOTIF" }, { ...b, execution: { backend: "CUDA_STATIC" } },
      { ...b, algorithm: "bfs" }, { ...b, sha256: "bad" }, { ...b, recordId: "" },
      { ...b, payload: null }, { ...b, payload: { ...b.payload, kind: "MOTIF_COUNTS" } },
      { ...b, payload: { ...b.payload, schemaVersion: 2 } },
      ...[
        { algorithm: "bfs" }, { totalVertices: 0.5 }, { totalVertices: -1 }, { totalVertices: "2" },
        { totalVertices: Number.MAX_SAFE_INTEGER + 1 }, { min: -1 }, { max: Infinity },
        { avg: NaN }, { avg: "0" }, { min: null }, { max: undefined },
      ].map(patch => ({ ...b, payload: { ...b.payload, data: { ...b.payload.data, ...patch } } })),
    ]) {
      await render({ records: [a, rejected], visibleRows: [a, rejected] });
      assert.equal(selectors().length, 0);
      assertCleared();
    }
  });

  await run("ambiguous records and duplicate choices cannot produce a comparison", async () => {
    const replacement = { ...b, sha256: "f".repeat(64) };
    for (const inputs of [
      { records: [a, b, b, c], visibleRows: [a, b, c] },
      { records: [a, b, replacement, c], visibleRows: [a, b, c] },
      { records: [a, b, c], visibleRows: [a, b, b, c] },
      { records: [a, b, c], visibleRows: [a, b, replacement, c] },
      { records: [a, b, { ...b, sha256: null }, c], visibleRows: [a, b, c] },
    ]) {
      await render(inputs);
      assert.deepEqual(options(), [a, c].map(idFor));
    }
    await render();
    await select(selectors()[0], idFor(a));
    assert([...selectors()[1].options].find(option => option.value === idFor(a)).disabled);
    await select(selectors()[1], idFor(a));
    assert.deepEqual(values(), [idFor(a), ""]);
    assert.equal(table(), null);
  });

  await run("display uses canonical snapshot, recorded precision, provenance and semantic table cells", async () => {
    await resetRoot();
    const alteredVisibility = { ...b, completedAt: "Forged timestamp", input: a.input, payload: a.payload, provenance: a.provenance };
    await render({ visibleRows: [a, alteredVisibility, c] });
    assert.equal(selectors()[0].options[1].textContent.trim(), completedAt + " · " + a.recordId);
    assert.equal(selectors()[0].options[2].textContent.trim(), completedAt + " · " + b.recordId);
    await choosePair();
    assert.deepEqual([...table().querySelectorAll("thead th")].map(cell => [cell.getAttribute("scope"), cell.textContent]),
      [["col", "Recorded field"], ["col", "Result A"], ["col", "Result B"]]);
    assert(bodyRows().every(row => row.querySelector("th").getAttribute("scope") === "row"));
    assert.deepEqual(valuesFor("Vertex count"), ["0", "2"]);
    assert.deepEqual(valuesFor("Minimum incidence degree"), ["0", "0"]);
    assert.deepEqual(valuesFor("Maximum incidence degree"), ["0", "2"]);
    assert.deepEqual(valuesFor("Mean incidence degree"), ["0", String(b.payload.data.avg)]);
    assert.deepEqual(valuesFor("Completed"), [completedAt, completedAt]);
    assert.deepEqual(valuesFor("Record ID"), [a.recordId, b.recordId]);
    assert.deepEqual(valuesFor("Origin"), ["Local", "Imported / unverified"]);
    assert.deepEqual(valuesFor("Preview input"), ["No", "Yes"]);
    assert.match(section().textContent, /Read-only historical snapshot data\. Degree counts the hyperedges containing a vertex\./);
    assert.match(section().textContent, /Recorded input digests Match/);
    assert.match(section().textContent, /does not authenticate authorship or execution/);
  });

  await run("digest differ and defensive unavailable states, with text-only rendering", async () => {
    const marker = "<comparison-probe>recorded time</comparison-probe>";
    for (const [digest, outcome] of [["2".repeat(64), "Differ"], [undefined, "Unavailable"], ["xyz", "Unavailable"]]) {
      const supplied = { ...b, completedAt: marker, input: { preview: true, contentSha256: digest } };
      const records = [a, supplied];
      await resetRoot();
      await render({ records, visibleRows: records });
      await choosePair();
      assert.match(section().textContent, new RegExp("Recorded input digests " + outcome));
      assert.equal(section().querySelector("comparison-probe"), null);
      assert.equal(valuesFor("Completed")[1], marker);
    }
  });

  await run("same-ID changed SHA, eligible-set growth and shrink clear at commit and never revive", async () => {
    const replacement = { ...b, sha256: "f".repeat(64) };
    const fourth = degree(15, "e");
    const changedUnselected = { ...c, sha256: "f".repeat(64) };
    for (const records of [[a, replacement, c], [a, b, changedUnselected], [a, b, c, fourth], [a, b], [a, c], []]) {
      await resetRoot();
      await render();
      await choosePair();
      const commits = [];
      await render({ records, visibleRows: records }, commits);
      assert(commits.length > 0);
      assert(commits.every(commit => !commit.output && commit.choices.every(value => value === "")));
      assert.match(statusText(), /choices cleared/);
      await render();
      assertCleared();
    }
    await render();
    await choosePair();
    await render({ records: [a, b, c, { ...traversal, sha256: "e".repeat(64) }], visibleRows: [c, b, a] });
    assert.deepEqual(values(), [idFor(a), idFor(b)]);
    assert(table());
  });

  await run("owner A/B/A, non-ready statuses and remount keep pair transient", async () => {
    await resetRoot();
    await render();
    await choosePair();
    const inB = [a, b, c].map(record => ({ ...record, projectId: projectB }));
    await render({ projectId: projectB, records: inB, visibleRows: inB });
    assertCleared();
    await choosePair();
    await render();
    assertCleared();
    for (const status of ["loading", "writing", "error"]) {
      await choosePair();
      const commits = [];
      await render({ status }, commits);
      assert(commits.length > 0);
      assert(commits.every(commit => !commit.output && !commit.choices.length));
      assert.match(statusText(), /not ready/);
      await render();
      assertCleared();
    }
    await choosePair();
    await resetRoot();
    await render();
    assertCleared();
  });

  await run("existing filters, inspection and explicit comparison clear stay independent", async () => {
    await renderPanel();
    await typeQuery("degree");
    await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    assert.match(details().textContent, /Graph version 11/);
    await choosePair();
    await typeQuery(" DeGrEe  ");
    assert(table());
    const origin = [...host.querySelectorAll(".analysis-history__filters select")][1];
    await select(origin, "LOCAL");
    assertCleared();
    assert.match(details().textContent, /Graph version 11/);
    await select(origin, "");
    assertCleared();
    await choosePair();
    const clear = button("Clear comparison");
    clear.focus();
    await click(clear);
    assertCleared();
    assert.equal(document.activeElement, clear);
    assert.equal(search().value, " DeGrEe  ");
    assert.match(details().textContent, /Graph version 11/);
  });

  await run("native controls expose names, preserve usable focus and recover after removal", async () => {
    assert.equal(section().querySelector("h4").textContent, "Compare Degree Distribution results");
    assert.equal(section().getAttribute("aria-labelledby"), section().querySelector("h4").id);
    assert.deepEqual(selectors().map(node => node.labels[0].firstChild.textContent), ["Result A", "Result B"]);
    assert(selectors().every(node => node.tagName === "SELECT" && node.tabIndex === 0));
    assert.equal(button("Clear comparison").type, "button");
    const first = selectors()[0];
    assert(first.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })));
    search().getClientRects = () => [{}]; // Happy DOM has no layout. Native visibility and tab order are later gates.
    first.focus();
    await choosePair();
    assert.equal(document.activeElement, first);
    await renderPanel({ records: [a, b] });
    assertCleared();
    assert.equal(document.activeElement, first);
    await renderPanel({ status: "error" });
    assert.equal(first.isConnected, false);
    assert.equal(document.activeElement, search());
    assert.match(statusText(), /not ready/);
  });

  await run("open confirmation dialog retains focus during invalidation", async () => {
    await renderPanel();
    await choosePair();
    selectors()[0].focus();
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    const confirmButton = dialog.appendChild(document.createElement("button"));
    confirmButton.textContent = "Confirm";
    confirmButton.focus();
    await renderPanel({ status: "writing" });
    assertCleared();
    assert.equal(document.activeElement, confirmButton);
    dialog.remove();
  });

  await run("comparison emits no passive effects and explicit existing actions are positive controls", async () => {
    await renderPanel();
    await choosePair();
    await click(button("Clear comparison"));
    await choosePair();
    await renderPanel({ records: [a, b] });
    assertCleared();
    assert.deepEqual(effects, []);
    await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    assert.deepEqual(effects, []);
    await click(button("Rerun on matching current input"));
    assert.deepEqual(effects.splice(0), [["rerun", a], ["network", "/analysis-test-control"]]);
    const deleteCommand = { kind: "delete", recordId: a.recordId, recordSha256: a.sha256 };
    await click(button("Delete historical result…"));
    assert.deepEqual(effects.splice(0), [
      ["review", deleteCommand], ["confirm", "Delete historical result?"],
      ["commit", { command: deleteCommand, projectId: projectA }],
      ["storage-access"], ["storage-open", "history-test-control"], ["storage-write", "delete"],
    ]);
    const clearCommand = { kind: "clear" };
    await click(button("Clear project analysis history…"));
    assert.deepEqual(effects.splice(0), [
      ["review", clearCommand], ["confirm", "Clear project analysis history?"],
      ["commit", { command: clearCommand, projectId: projectA }],
      ["storage-access"], ["storage-open", "history-test-control"], ["storage-write", "clear"],
    ]);
  });

  console.log(JSON.stringify({ scope: "8E", result: "PASS", passed: cases.length, cases,
    evidence: "Mounted StrictMode Happy DOM with snapshot, storage, network and action doubles. Native Chrome, IndexedDB and two-tab observation are separate." }));
} finally {
  if (root) await act(async () => root.unmount());
  for (const restore of restoreInstrumentation.reverse()) restore();
  await vite.close();
  await window.happyDOM.close();
}
