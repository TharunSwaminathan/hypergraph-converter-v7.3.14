import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { createServer } from "vite";
import { createGraphState } from "../src/graph/graphState.js";
import { historyDigest, sealHistoryRecord, validateHistoryRecord, rebasePortableHistory, HISTORY_LIMITS } from "../src/persistence/analysisHistorySchema.js";
import { cpuRecord } from "./fixtures/candy-scope8b-history.mjs";

const projectA = "00000000-0000-4000-8000-000000000001";
const projectB = "00000000-0000-4000-8000-000000000002";
const uuid = number => "00000000-0000-4000-8000-" + String(number).padStart(12, "0");
const copy = structuredClone;
const graph = (sizes, graphType = "Hypergraph") => createGraphState(sizes.map((size, index) => ({
  id: "h" + index, vertices: Array.from({ length: size }, (_, i) => "v" + index + "-" + i),
})), { graphType });
const makeRecord = (id, sizes, owner = projectA, graphType = "Hypergraph") =>
  cpuRecord(owner, { algorithm: "connected_components", operationId: uuid(id), graph: graph(sizes, graphType), preview: graphType === "DynamicHypergraph" });
async function reseal(record) {
  record.resultSha256 = await historyDigest(record.payload);
  return sealHistoryRecord(record);
}
const first = await makeRecord(11, [3, 2]);
const second = await makeRecord(12, [4, 1]);
const third = await makeRecord(13, [2, 1]);
const degreeA = await cpuRecord(projectA, { algorithm: "degree_distribution", operationId: uuid(21), graph: graph([2, 1]) });
const degreeB = await cpuRecord(projectA, { algorithm: "degree_distribution", operationId: uuid(22), graph: graph([3]) });
const other = await cpuRecord(projectA, { algorithm: "bfs", operationId: uuid(23) });
const retained = [first, second, third, degreeA, degreeB, other];

const window = new Window({ url: "http://127.0.0.1:5173" });
Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, "navigator", { configurable: true, value: window.navigator });
const vite = await createServer({
  server: { middlewareMode: true, ws: false, watch: { ignored: ["**/artifacts/**"] } },
  appType: "custom", logLevel: "error",
});
const cases = [], upstreamAdmitted = [], upstreamRejected = [], controlled = [];
const restoreInstrumentation = [];
let root, act;
try {
  const { createElement: h, StrictMode, useLayoutEffect, Profiler, act: reactAct } = await import("react");
  act = reactAct;
  const { createRoot } = await import("react-dom/client");
  const { default: Comparison } = await vite.ssrLoadModule("/src/components/AnalysisHistoryComparison.jsx");
  const { default: Panel } = await vite.ssrLoadModule("/src/components/AnalysisHistoryPanel.jsx");
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const region = () => host.querySelector(".analysis-history__comparison");
  const selects = () => [...region().querySelectorAll("select")];
  const radios = () => [...region().querySelectorAll('input[type="radio"]')];
  const family = () => radios().find(node => node.checked)?.value;
  const table = () => region().querySelector("table");
  const values = () => selects().map(node => node.value);
  const optionIds = () => selects().length ? [...selects()[0].options].slice(1).map(option => option.value) : [];
  const id = record => JSON.stringify([record.recordId, record.sha256]);
  const status = () => region().querySelector('[role="status"]').textContent;
  const cells = label => [...table().querySelectorAll("tbody tr")].find(row => row.querySelector("th").textContent === label)?.querySelectorAll("td");
  const recorded = label => [...cells(label)].map(cell => cell.textContent);
  const sizes = side => [...cells("Recorded component sizes")[side].querySelectorAll("li")].map(li => li.textContent);
  const button = label => [...host.querySelectorAll("button")].find(node => node.textContent.trim() === label);
  const inspection = () => host.querySelector('article[aria-label="Historical analysis result"]');
  const search = () => host.querySelector('input[type="search"]');
  const state = () => ({ family: family(), table: !!table(), choices: values() });
  let observedCommits = null;
  function CommitProbe({ children, commits }) {
    useLayoutEffect(() => { if (commits) commits.push(state()); });
    return children;
  }
  async function mount(element, commits = null) {
    await act(async () => root.render(h(StrictMode, null,
      h(Profiler, { id: "comparison", onRender: () => { if (observedCommits) observedCommits.push(state()); } },
        h(CommitProbe, { commits }, element)))));
  }
  function render(patch = {}, commits) {
    return mount(h(Comparison, { projectId: projectA, status: "ready", records: retained, visibleRows: retained, ...patch }), commits);
  }
  async function reset() {
    await act(async () => root.unmount());
    root = createRoot(host);
  }
  async function select(node, value) {
    assert(node);
    await act(async () => {
      node.value = value;
      node.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
  }
  async function click(node) { assert(node); await act(async () => node.click()); }
  async function chooseFamily(value) {
    const radio = radios().find(node => node.value === value);
    assert(radio);
    if (!radio.checked) await click(radio);
    assert.equal(family(), value);
  }
  async function pair(a = first, b = second) {
    await select(selects()[0], id(a));
    assert.equal(table(), null);
    await select(selects()[1], id(b));
    assert(table());
  }
  function cleared() { assert.equal(table(), null); assert(values().every(value => value === "")); }
  async function cc(records = retained, visibleRows = records, patch = {}) {
    await render({ records, visibleRows, ...patch });
    await chooseFamily("connected_components");
  }
  async function run(name, fn) {
    try { await fn(); cases.push(name); }
    catch (error) { console.error("Scope 8F case failed:", name); throw error; }
  }
  async function rejected(record, visible = record) {
    await reset();
    await cc([first, record], [first, visible]);
    assert.equal(selects().length, 0);
    cleared();
  }

  await run("native radio structure, exact families, default Degree and unchanged numeric semantics", async () => {
    await render();
    assert.equal(family(), "degree_distribution");
    assert.deepEqual(radios().map(node => node.value), ["degree_distribution", "connected_components", "bfs"]);
    assert.equal(radios()[0].name, radios()[1].name);
    assert.equal(region().querySelector("legend").textContent, "Comparison algorithm");
    assert.equal(region().querySelector("h4").textContent, "Compare Degree Distribution results");
    assert.equal(region().getAttribute("aria-labelledby"), region().querySelector("h4").id);
    assert.deepEqual(optionIds(), [degreeA, degreeB].map(id));
    await pair(degreeA, degreeB);
    assert.deepEqual(recorded("Mean incidence degree"), [degreeA, degreeB].map(r => String(r.payload.data.avg)));
    assert.deepEqual(recorded("Vertex count"), [degreeA, degreeB].map(r => String(r.payload.data.totalVertices)));
    await chooseFamily("connected_components");
    assert.equal(region().querySelector("h4").textContent, "Compare Connected Components results");
    assert.equal(region().querySelector('[role="status"]').getAttribute("aria-atomic"), "true");
    assert.deepEqual(optionIds(), [first, second, third].map(id));
    cleared();
    await pair();
    assert.deepEqual(recorded("Component count"), ["2", "2"]);
    assert.deepEqual(sizes(0), ["3", "2"]); assert.deepEqual(sizes(1), ["4", "1"]);
    assert.equal(table().getAttribute("aria-label"), "Recorded Connected Components comparison");
    assert.deepEqual([...table().querySelectorAll("thead th")].map(th => [th.scope, th.textContent]), [["col", "Recorded field"], ["col", "Result A"], ["col", "Result B"]]);
    assert([...table().querySelectorAll("tbody th")].every(th => th.scope === "row"));
    assert.match(region().textContent, /List positions do not identify corresponding components/);
    for (const forbidden of ["Vertex count", "Largest component", "Smallest component", "Minimum incidence degree"]) assert(![...table().querySelectorAll("tbody th")].some(th => th.textContent === forbidden));
  });

  await run("sealed G05 fixtures distinguish upstream admission from comparison rejection", async () => {
    const mutateCases = [
      ["duplicate component ID", true, d => { d.components[1].id = d.components[0].id; }],
      ["component ID outside count", true, d => { d.components[1].id = d.count; }],
      ["empty component", true, d => { const c = d.components[1]; d.vertexToComponent.mapEntries = d.vertexToComponent.mapEntries.filter(([, n]) => n !== c.id); c.vertices = []; c.size = 0; }],
      ["duplicate member within component", true, d => { d.components[0].vertices[1] = d.components[0].vertices[0]; }],
      ["duplicate member across components", true, d => { d.components[1].vertices[0] = d.components[0].vertices[0]; }],
      ["missing mapping", true, d => { d.vertexToComponent.mapEntries.pop(); }],
      ["extra mapping", true, d => { d.vertexToComponent.mapEntries.push(["extra", 0]); }],
      ["wrong mapping assignment", true, d => { d.vertexToComponent.mapEntries[0][1] = 1 - d.vertexToComponent.mapEntries[0][1]; }],
      ["count mismatch", false, d => { d.count++; }],
      ["negative count", false, d => { d.count = -1; }],
      ["fraction count", false, d => { d.count = 1.25; }],
      ["unsafe count", false, d => { d.count = Number.MAX_SAFE_INTEGER + 1; }],
      ["negative ID", false, d => { d.components[0].id = -1; }],
      ["fraction ID", false, d => { d.components[0].id = 0.5; }],
      ["unsafe ID", false, d => { d.components[0].id = Number.MAX_SAFE_INTEGER + 1; }],
      ["size mismatch", false, d => { d.components[0].size++; }],
      ["negative size", false, d => { d.components[0].size = -1; }],
      ["fraction size", false, d => { d.components[0].size = 1.5; }],
      ["unsafe size", false, d => { d.components[0].size = Number.MAX_SAFE_INTEGER + 1; }],
      ["non-string member", false, d => { d.components[0].vertices[0] = 42; }],
      ["duplicate map key", false, d => { d.vertexToComponent.mapEntries[1][0] = d.vertexToComponent.mapEntries[0][0]; }],
      ["invalid map index", false, d => { d.vertexToComponent.mapEntries[0][1] = d.count; }],
      ["non-string map key", false, d => { d.vertexToComponent.mapEntries[0][0] = 42; }],
      ["malformed map tuple", false, d => { d.vertexToComponent.mapEntries[0].push(0); }],
      ["zero count with components", false, d => { d.count = 0; }],
      ["zero count with mapping", false, d => { d.count = 0; d.components = []; }],
    ];
    for (const [name, admitted, mutate] of mutateCases) {
      const record = copy(second);
      mutate(record.payload.data);
      const sealed = await reseal(record);
      if (admitted) {
        await validateHistoryRecord(sealed, projectA);
        upstreamAdmitted.push(name);
      } else {
        await assert.rejects(() => validateHistoryRecord(sealed, projectA));
        upstreamRejected.push(name);
      }
      const before = JSON.stringify(sealed);
      await rejected(sealed);
      assert.equal(JSON.stringify(sealed), before, name);
    }
  });

  await run("defensive CC injection cases fail closed without executing accessors", async () => {
    let invoked = 0;
    const accessor = (object, key) => Object.defineProperty(object, key, { enumerable: true, configurable: true, get() { invoked++; throw Error("getter executed"); } });
    const injections = [
      ["null payload", r => { r.payload = null; }],
      ["null data", r => { r.payload.data = null; }],
      ["null components", r => { r.payload.data.components = null; }],
      ["null component", r => { r.payload.data.components[0] = null; }],
      ["null membership", r => { r.payload.data.components[0].vertices = null; }],
      ["null mapping", r => { r.payload.data.vertexToComponent = null; }],
      ["null tuple", r => { r.payload.data.vertexToComponent.mapEntries[0] = null; }],
      ["sparse components", r => { delete r.payload.data.components[0]; }],
      ["sparse membership", r => { delete r.payload.data.components[0].vertices[0]; }],
      ["sparse map", r => { delete r.payload.data.vertexToComponent.mapEntries[0]; }],
      ["sparse tuple", r => { delete r.payload.data.vertexToComponent.mapEntries[0][0]; }],
      ["array extra property", r => { r.payload.data.components.extra = 1; }],
      ["nonfinite count", r => { r.payload.data.count = Infinity; }],
      ["coerced size", r => { r.payload.data.components[0].size = "4"; }],
      ["exotic component", r => { r.payload.data.components[0] = new Date(); }],
      ["exotic map", r => { r.payload.data.vertexToComponent = new Map(); }],
      ["cyclic data", r => { r.payload.data.loop = r.payload.data; }],
      ["unsafe property", r => { Object.defineProperty(r.payload.data, "__proto__", { value: {}, enumerable: true }); }],
      ["symbol property", r => { r.payload.data[Symbol("injected")] = 1; }],
      ["record ID accessor", r => accessor(r, "recordId")],
      ["algorithm accessor", r => accessor(r, "algorithm")],
      ["payload accessor", r => accessor(r, "payload")],
      ["component accessor", r => accessor(r.payload.data.components[0], "size")],
      ["member accessor", r => accessor(r.payload.data.components[0].vertices, "0")],
      ["map entry accessor", r => accessor(r.payload.data.vertexToComponent.mapEntries, "0")],
      ["unused-field accessor", r => accessor(r.input, "graphFingerprint")],
      ["over-limit count/array", r => { r.payload.data.components = new Array(10001).fill(r.payload.data.components[0]); r.payload.data.count = 10001; }],
      ["over-limit string", r => { r.payload.data.components[0].vertices[0] = "x".repeat(60001); }],
      ["over-limit depth", r => { let cursor = r.payload.data; for (let n = 0; n < 22; n++) cursor = cursor.nested = {}; }],
      ["wrong graph type", r => { r.input.graphType = "Graph"; }],
      ["invalid timestamp", r => { r.completedAt = "<script>invalid</script>"; }],
      ["invalid provenance", r => { r.provenance.origin = "TRUSTED"; }],
      ["inconsistent origin", r => { r.provenance.sourceProjectId = projectB; }],
      ["wrong parameter", r => { r.parameters.startVertex = "A"; }],
      ["wrong schema", r => { r.schemaVersion = 2; }],
      ["wrong payload schema", r => { r.payload.schemaVersion = 2; }],
      ["wrong backend", r => { r.execution.backend = "CUDA_STATIC"; }],
      ["wrong kind", r => { r.payload.kind = "MOTIF_COUNTS"; }],
      ["wrong analysis type", r => { r.analysisType = "HYPERGRAPH_MOTIF"; }],
      ["status not completed", r => { r.status = "running"; }],
      ["wrong nested algorithm", r => { r.payload.data.algorithm = "bfs"; }],
      ["invalid record SHA", r => { r.sha256 = "invalid"; }],
    ];
    for (const [name, mutate] of injections) {
      const record = copy(second);
      mutate(record);
      await rejected(record);
      controlled.push(name);
    }
    assert.equal(invoked, 0);
    for (const collection of [[first, , second], Object.assign([first, second], { extra: true }), new Array(25).fill(second)]) {
      await reset(); await cc(collection); assert.equal(selects().length, 0);
    }
    const withAccessor = [first, second];
    accessor(withAccessor, "1");
    await reset(); await cc(withAccessor); assert.equal(selects().length, 0); assert.equal(invoked, 0);
  });

  await run("valid sealed zero, singleton, near-byte-limit and over-limit inputs", async () => {
    const zero = copy(second);
    zero.payload.data = { algorithm: "connected_components", count: 0, components: [], vertexToComponent: { mapEntries: [] } };
    const sealedZero = await reseal(zero);
    await validateHistoryRecord(sealedZero, projectA);
    const singleton = await makeRecord(31, [1]);
    await reset(); await cc([sealedZero, singleton]); await pair(sealedZero, singleton);
    assert.deepEqual(recorded("Component count"), ["0", "1"]);
    assert.match(cells("Recorded component sizes")[0].textContent, /No recorded components/);
    assert.deepEqual(sizes(0), []); assert.deepEqual(sizes(1), ["1"]);
    const large = copy(second);
    const verts = Array.from({ length: 4500 }, (_, i) => "v" + String(i).padStart(20, "0"));
    large.payload.data = { algorithm: "connected_components", count: 1,
      components: [{ id: 0, vertices: verts, size: verts.length, color: "#aaa" }],
      vertexToComponent: { mapEntries: verts.map(v => [v, 0]) } };
    const sealedLarge = await reseal(large);
    await validateHistoryRecord(sealedLarge, projectA);
    const byteCount = new TextEncoder().encode(JSON.stringify(sealedLarge)).byteLength;
    assert(byteCount > HISTORY_LIMITS.recordBytes * 0.8 && byteCount < HISTORY_LIMITS.recordBytes, String(byteCount));
    await reset(); await cc([first, sealedLarge]); await pair(first, sealedLarge);
    assert.deepEqual(sizes(1), ["4500"]);
    const oversized = copy(sealedLarge);
    const longer = verts.map(v => v + "x".repeat(45));
    oversized.payload.data.components[0].vertices = longer;
    oversized.payload.data.vertexToComponent.mapEntries = longer.map(v => [v, 0]);
    await rejected(oversized);
    console.log("Near-limit admitted sealed record bytes:", byteCount);
  });

  await run("unsorted imported record, exactly twelve and more than twelve sizes, safe text and mixed graph types", async () => {
    const twelve = await makeRecord(41, Array.from({ length: 12 }, (_, i) => i % 3 + 1));
    const source = await makeRecord(42, [3, 1, 2, 1, 4, 1, 1, 2, 1, 3, 1, 2, 1, 5], projectB, "DynamicHypergraph");
    const unsorted = copy(source);
    unsorted.payload.data.components.reverse();
    // User-controlled component color is schema-valid text, but never rendered as style or markup.
    unsorted.payload.data.components[0].color = "<img src=x onerror=alert(1)>";
    const rebased = await rebasePortableHistory([await reseal(unsorted)], projectB, projectA, 1);
    const imported = rebased.records[0];
    await validateHistoryRecord(imported, projectA);
    const spoofVisible = { ...imported, payload: twelve.payload, provenance: twelve.provenance, input: twelve.input, completedAt: "spoofed" };
    await reset(); await cc([twelve, imported], [twelve, spoofVisible]); await pair(twelve, imported);
    assert.deepEqual(sizes(0), twelve.payload.data.components.map(c => String(c.size)));
    assert.deepEqual(sizes(1), imported.payload.data.components.slice(0, 12).map(c => String(c.size)));
    assert(!cells("Recorded component sizes")[0].textContent.includes("omitted"));
    assert.match(cells("Recorded component sizes")[1].textContent, /2 more recorded components omitted/);
    assert.deepEqual(recorded("Origin"), ["Local", "Imported / unverified"]);
    assert.deepEqual(recorded("Recorded graph type"), ["Hypergraph", "DynamicHypergraph"]);
    assert.deepEqual(recorded("Preview input"), ["No", "Yes"]);
    assert.deepEqual(recorded("Record ID"), [twelve.recordId, imported.recordId]);
    assert.deepEqual(recorded("Completed"), [twelve.completedAt, imported.completedAt]);
    assert(!region().querySelector("img,script") && !region().textContent.includes("onerror") && !region().textContent.includes("v0-0"));
    assert.equal(region().querySelectorAll(".analysis-history__component-sizes").length, 2);
    assert.match(region().textContent, /Recorded input digests Differ/);
  });

  await run("digest Match and defensive Unavailable, preserve imported provenance", async () => {
    const fromB = await makeRecord(50, [3, 2], projectB);
    const imported = (await rebasePortableHistory([fromB], projectB, projectA, 1)).records[0];
    await reset(); await cc([first, imported]); await pair(first, imported);
    assert.match(region().textContent, /Recorded input digests Match/);
    assert.equal(recorded("Origin")[1], "Imported / unverified");
    for (const digest of [undefined, null, "bad", "A".repeat(64), 42]) {
      const supplied = copy(imported);
      if (digest === undefined) delete supplied.input.contentSha256;
      else supplied.input.contentSha256 = digest;
      await reset(); await cc([first, supplied]); await pair(first, supplied);
      assert.match(region().textContent, /Recorded input digests Unavailable/);
    }
  });

  await run("canonical tuple, owner and duplicate identity rejection including inactive family", async () => {
    for (const [records, visible] of [
      [[first, second], [first, { ...second, sha256: "f".repeat(64) }]],
      [[first, second], [first, { ...second, projectId: projectB }]],
      [[first, { ...second, projectId: projectB }], [first, second]],
      [[first, second, { ...degreeA, recordId: second.recordId }], [first, second]],
      [[first, second], [first, second, { ...degreeA, recordId: second.recordId }]],
      [[first, second, second], [first, second]],
      [[first, second], [first, second, second]],
      [[first, second], [first, other]],
    ]) {
      await reset(); await cc(records, visible); assert.equal(selects().length, 0);
    }
    await reset(); await cc([first, second]);
    await select(selects()[0], id(first));
    assert([...selects()[1].options].find(option => option.value === id(first)).disabled);
    await select(selects()[1], id(first)); assert.equal(table(), null);
    assert.deepEqual(values(), [id(first), ""]);
    await render({ projectId: null }); cleared();
  });

  await run("family switching, active-set changes, same-ID substitution, equivalent and inactive-family changes", async () => {
    await reset(); await render(); await pair(degreeA, degreeB);
    observedCommits = [];
    await chooseFamily("connected_components"); cleared();
    assert(observedCommits.every(commit => !commit.table && commit.choices.every(value => value === "")));
    observedCommits = null;
    await pair();
    await chooseFamily("degree_distribution"); cleared();
    await chooseFamily("connected_components"); cleared();
    await pair();
    const inactiveReplacement = { ...degreeA, sha256: "a".repeat(64) };
    const reordered = [third, second, first, inactiveReplacement, degreeB];
    await render({ records: reordered, visibleRows: reordered });
    assert.deepEqual(values(), [id(first), id(second)]); assert(table());
    for (const records of [[first, { ...second, sha256: "f".repeat(64) }, third], [first, second], [first, second, third, await makeRecord(88, [1])]]) {
      const commits = [];
      await render({ records, visibleRows: records }, commits);
      assert(commits.length && commits.every(commit => !commit.table && commit.choices.every(value => value === "")));
      await render(); cleared(); await pair();
    }
  });

  await run("nonready, direct owner changes and remount default without revival", async () => {
    await reset(); await cc(); await pair();
    for (const pending of ["loading", "writing", "error"]) {
      const commits = [];
      await render({ status: pending }, commits);
      assert(commits.length && commits.every(value => !value.table && !value.choices.length));
      assert.equal(radios().length, 3); assert.equal(family(), "connected_components");
      assert.match(status(), /not ready/);
      await render(); cleared(); await pair();
    }
    await render({ projectId: projectB, records: [], visibleRows: [] });
    assert.equal(family(), "degree_distribution"); cleared();
    await render(); assert.equal(family(), "degree_distribution"); cleared();
    await chooseFamily("connected_components"); await pair();
    await reset(); await render(); assert.equal(family(), "degree_distribution"); cleared();
  });

  await run("stale-ready supplied snapshot remains labelled until new rows or status arrive", async () => {
    await reset(); await cc(); await pair();
    // Controlled supplied-snapshot model only: actual cross-tab delivery is a native gate.
    await render({ records: [...retained], visibleRows: [...retained] });
    assert.deepEqual(values(), [id(first), id(second)]);
    assert.match(region().textContent, /Read-only historical snapshot data/);
    const replacement = retained.filter(record => record !== first);
    const commits = [];
    await render({ records: replacement, visibleRows: replacement }, commits);
    assert(commits.length && commits.every(commit => !commit.table && commit.choices.every(value => value === "")));
    await render(); cleared();
  });

  const effects = [], synthetic = { graph: "unchanged", project: "A", history: "same", ledger: "same", memory: "same", settings: "same" };
  const frozenSynthetic = JSON.stringify(synthetic);
  const effectsBefore = JSON.stringify(retained);
  function instrument(target, key, descriptor) {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, ...descriptor });
    restoreInstrumentation.push(() => { if (previous) Object.defineProperty(target, key, previous); else delete target[key]; });
  }
  const fakeIdb = { open: () => { effects.push("idb-open"); return { put: () => effects.push("idb-write") }; } };
  for (const target of [globalThis, window]) {
    instrument(target, "indexedDB", { get: () => { effects.push("idb-access"); return fakeIdb; } });
    instrument(target, "fetch", { value: async () => { effects.push("network"); return new Response(null, { status: 204 }); } });
    for (const key of ["localStorage", "sessionStorage", "XMLHttpRequest", "WebSocket"]) instrument(target, key, { get: () => { effects.push(key); return {}; } });
  }
  const coordinator = {
    review: async command => { effects.push("review:" + command.kind); return { command }; },
    commitReview: async review => { effects.push("commit:" + review.command.kind); globalThis.indexedDB.open("test").put("control"); },
  };
  const history = { projectId: projectA, status: "ready", records: retained, message: "History available.", inputDigest: first.input.contentSha256, coordinator };
  const actions = { confirm: async () => { effects.push("confirm"); return true; }, onRerun: async record => { effects.push("rerun:" + record.recordId); await globalThis.fetch("/test-control"); } };
  const panel = (patch = {}, commits) => mount(h(Panel, { history: { ...history, ...patch }, ...actions }), commits);
  async function query(value) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(search(), value);
      search().dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  }

  await run("mounted existing parent filters, inspection, focus and action separation with positive controls", async () => {
    await reset(); await panel(); await chooseFamily("connected_components");
    await query("Connected");
    await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    assert(inspection()); assert.match(inspection().textContent, /Connected Components/);
    await pair();
    await query(" conNECTed "); assert(table());
    const selected = selects()[0];
    search().getClientRects = () => [{}];
    selected.focus();
    await panel({ records: [first, second, degreeA, degreeB] });
    cleared(); assert.equal(document.activeElement, selected);
    await pair();
    await panel({ status: "writing", records: [first, second, degreeA, degreeB] });
    cleared(); assert.equal(selected.isConnected, false); assert.equal(document.activeElement, search()); assert.equal(radios().length, 3);
    await panel(); cleared(); await pair();
    await query("missing"); cleared(); await query("connected"); cleared();
    await pair(); await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    const inspectedBeforeClear = inspection().textContent;
    const clear = button("Clear comparison"); clear.focus(); await click(clear);
    cleared(); assert.equal(family(), "connected_components"); assert.equal(document.activeElement, clear); assert.equal(search().value, "connected");
    assert.equal(inspection().textContent, inspectedBeforeClear);
    await pair(); selects()[0].focus();
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    const confirm = dialog.appendChild(document.createElement("button")); confirm.focus();
    await panel({ status: "error" }); cleared(); assert.equal(document.activeElement, confirm);
    dialog.remove();
    assert.deepEqual(effects, []); assert.equal(JSON.stringify(retained), effectsBefore); assert.equal(JSON.stringify(synthetic), frozenSynthetic);
    await panel(); await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    await click(button("Rerun on matching current input"));
    assert.deepEqual(effects.splice(0), ["rerun:" + first.recordId, "network"]);
    await click(button("Delete historical result…"));
    assert.deepEqual(effects.splice(0), ["review:delete", "confirm", "commit:delete", "idb-access", "idb-open", "idb-write"]);
    await click(button("Clear project analysis history…"));
    assert.deepEqual(effects.splice(0), ["review:clear", "confirm", "commit:clear", "idb-access", "idb-open", "idb-write"]);
  });

  console.log(JSON.stringify({ scope: "8F", result: "PASS", passed: cases.length, cases, upstreamAdmitted, upstreamRejected, controlled,
    evidence: "Mounted StrictMode Happy DOM, sealed schema fixtures, simulated storage/network/action controls. Native browser, real IndexedDB, actual model and exact-SHA qualification deferred." }));
} finally {
  if (root) await act(async () => root.unmount());
  for (const restore of restoreInstrumentation.reverse()) restore();
  await vite.close();
  await window.happyDOM.close();
}
