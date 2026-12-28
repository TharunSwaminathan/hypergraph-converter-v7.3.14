import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Window } from "happy-dom";
import { createServer } from "vite";
import { createGraphState } from "../src/graph/graphState.js";
import { runBFS } from "../src/algorithms/bfs.js";
import {
  historyCompletionRecord, historyDigest, sealHistoryRecord, validateHistoryRecord,
  sealHistoryEnvelope, verifyHistoryEnvelope, rebasePortableHistory, HISTORY_LIMITS,
} from "../src/persistence/analysisHistorySchema.js";
import { exportAnalysisHistory, decodeHistoryPortable, stageAnalysisHistory } from "../src/persistence/analysisHistoryPortability.js";
import { stableStringify } from "../src/graph/graphFingerprint.js";
import { cpuRecord } from "./fixtures/candy-scope8b-history.mjs";
import { setup, values as storeValues } from "./fixtures/candy-scope8c-history-portability.mjs";

// These are producer/retained-record checks and mounted StrictMode comparison
// tests. Storage, network and actions in the mounted harness are controlled
// doubles. Native Chrome, real IndexedDB, cross-tab and model checks are separate.
const projectA = "00000000-0000-4000-8000-000000000001";
const projectB = "00000000-0000-4000-8000-000000000002";
const uuid = value => "00000000-0000-4000-8000-" + String(value).padStart(12, "0");
const clone = structuredClone;
const familyOrder = ["degree_distribution", "connected_components", "bfs"];
const rowVisits = "Recorded visit order and distance";
const rowStart = "Recorded start vertex";
const rowReached = "Reached membership vertex count";
const rowTotal = "Total membership vertex count";
const suffix = " [abbreviated]";
let nextId = 100;
const graphOf = (memberships, graphType = "Hypergraph") =>
  createGraphState(memberships.map((vertices, i) => ({ id: "h" + i, vertices })), { graphType });

async function makeBfs(memberships, start, { owner = projectA, graphType = "Hypergraph", preview = false } = {}) {
  const graph = graphOf(memberships, graphType);
  return historyCompletionRecord({
    projectId: owner, operationId: uuid(nextId++), createdAt: "2026-11-01T00:00:00.000Z",
    completedAt: "2026-11-01T00:00:01.000Z", graph, hyperedges: graph.hyperedges,
    workspacePublicationRevision: 2, preview, algorithm: "bfs",
    parameters: { startVertex: start, targetVertex: null }, result: runBFS(graph.hyperedges, start),
  });
}

async function reseal(record) {
  record.resultSha256 = await historyDigest(record.payload);
  return sealHistoryRecord(record);
}

const disjointMemberships = [["A", "B"], ["A", "C"], ["B", "D"], ["C", "E"], ["X", "Y"]];
const first = await makeBfs(disjointMemberships, "A");
const second = await makeBfs(disjointMemberships, "C", { graphType: "DynamicHypergraph", preview: true });
const connected = await makeBfs([["A", "B"], ["B", "C"]], "A");
const singleton = await makeBfs([["solo"]], "solo");
const absent = await makeBfs([["A", "B"]], "unavailable-root");
const degreeA = await cpuRecord(projectA, { graph: graphOf([["A", "B"]]), algorithm: "degree_distribution", operationId: uuid(nextId++) });
const degreeB = await cpuRecord(projectA, { graph: graphOf([["A", "B", "C"], ["A"]]), algorithm: "degree_distribution", operationId: uuid(nextId++) });
const ccA = await cpuRecord(projectA, { graph: graphOf([["A"], ["B", "C"]]), algorithm: "connected_components", operationId: uuid(nextId++) });
const ccB = await cpuRecord(projectA, { graph: graphOf([["A", "B", "C"]]), algorithm: "connected_components", operationId: uuid(nextId++) });
const invalidFamily = { ...clone(degreeA), algorithm: "bfs", label: "Breadth-First Search", recordId: uuid(nextId++) };
const retained = [first, second, connected, degreeA, degreeB, ccA, ccB, invalidFamily];

function traversalData(start, visitOrder, distances, edgesUsed, total = visitOrder.length) {
  return { algorithm: "bfs", startVertex: start, visitOrder, edgesUsed,
    distances: { mapEntries: visitOrder.map((v, i) => [v, distances[i]]) }, reached: visitOrder.length, total };
}
function starData(start, children, total = children.length + 1) {
  return traversalData(start, [start, ...children], [0, ...children.map(() => 1)],
    children.map(to => ({ from: start, to })), total);
}
async function sealedData(data) {
  const record = clone(first);
  record.recordId = uuid(nextId++);
  record.parameters = { startVertex: data.startVertex, targetVertex: null };
  record.payload.data = data;
  return reseal(record);
}
const goodFifoData = () => traversalData("A", ["A", "B", "C", "D", "E"], [0, 1, 1, 2, 2],
  [{ from: "A", to: "B" }, { from: "A", to: "C" }, { from: "B", to: "D" }, { from: "C", to: "E" }]);
const badFifoData = () => traversalData("A", ["A", "B", "C", "E", "D"], [0, 1, 1, 2, 2],
  [{ from: "A", to: "B" }, { from: "A", to: "C" }, { from: "C", to: "E" }, { from: "B", to: "D" }]);
const positive = await sealedData(goodFifoData());
const invalidFifo = await sealedData(badFifoData());
const chain = count => Array.from({ length: count - 1 }, (_, i) =>
  ["v" + String(i).padStart(2, "0"), "v" + String(i + 1).padStart(2, "0")]);

// Direct producer and exact retained-payload tests.
assert.deepEqual(first.payload.data, {
  algorithm: "bfs", startVertex: "A", visitOrder: ["A", "B", "C", "D", "E"],
  edgesUsed: goodFifoData().edgesUsed, distances: goodFifoData().distances, reached: 5, total: 7,
});
assert.equal(second.payload.data.startVertex, "C");
assert.equal(second.payload.data.reached, 5);
assert.equal(second.payload.data.total, 7);
assert.deepEqual(singleton.payload.data, starData("solo", []));
assert.deepEqual(absent.payload.data, traversalData("unavailable-root", [], [], [], 2));
assert(!Object.hasOwn(first.payload.data, "steps"));
assert(!Object.hasOwn(first.payload.data, "previous"));
for (const r of [first, second, connected, singleton, absent, positive, invalidFifo]) await validateHistoryRecord(r, projectA);

// Static architecture guard checks the normal comparison entry point, without
// depending on Git metadata or performing an algorithm/model request.
const comparisonSource = await readFile(new URL("../src/components/AnalysisHistoryComparison.jsx", import.meta.url), "utf8");
const comparisonCss = await readFile(new URL("../src/components/AnalysisHistoryPanel.css", import.meta.url), "utf8");
assert.deepEqual([...comparisonSource.matchAll(/^import .*? from ["']([^"']+)["'];$/gm)].map(m => m[1]), ["react"]);
assert.match(comparisonSource, /function AnalysisHistoryComparison\(\{ projectId, status, records, visibleRows \}\)/);
assert(!/\b(?:fetch|runBFS|runSelection|indexedDB\.open|mutateAnalysisHistory|confirm|onRerun)\s*\(/.test(comparisonSource));
assert(!/dangerouslySetInnerHTML|<iframe|<script/.test(comparisonSource));
assert.match(comparisonCss, /\.analysis-history__visit-order/);
assert.match(comparisonCss, /overflow-wrap:\s*anywhere/);

const window = new Window({ url: "http://127.0.0.1:5173" });
Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement, Event: window.Event, IS_REACT_ACT_ENVIRONMENT: true });
Object.defineProperty(globalThis, "navigator", { configurable: true, value: window.navigator });
const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: { ignored: ["**/artifacts/**"] } }, appType: "custom", logLevel: "error" });
const cases = [], admitted = [], upstreamRejected = [], controlled = [];
const restores = [];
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
  const radios = () => [...region().querySelectorAll('input[type="radio"]')];
  const family = () => radios().find(radio => radio.checked)?.value;
  const selects = () => [...region().querySelectorAll("select")];
  const values = () => selects().map(select => select.value);
  const table = () => region().querySelector("table");
  const id = r => JSON.stringify([r.recordId, r.sha256]);
  const options = () => selects().length ? [...selects()[0].options].slice(1).map(option => option.value) : [];
  const cells = label => [...table().querySelectorAll("tbody tr")].find(row => row.querySelector("th").textContent === label)?.querySelectorAll("td");
  const recorded = label => [...cells(label)].map(cell => cell.textContent);
  const visits = side => [...cells(rowVisits)[side].querySelectorAll("ol li")].map(li => ({
    label: li.querySelector("bdi").textContent, distance: li.querySelector("span").textContent,
  }));
  const status = () => region().querySelector('[role="status"]').textContent;
  const button = label => [...host.querySelectorAll("button")].find(node => node.textContent.trim() === label);
  const search = () => host.querySelector('input[type="search"]');
  const inspection = () => host.querySelector('article[aria-label="Historical analysis result"]');
  const snapshot = () => ({ family: family(), table: Boolean(table()), choices: values() });
  const initial = { projectId: projectA, status: "ready", records: retained, visibleRows: retained };
  let observedCommits = null;
  function Probe({ children, commits }) {
    useLayoutEffect(() => { if (commits) commits.push(snapshot()); });
    return children;
  }
  async function mount(element, commits = null) {
    await act(async () => root.render(h(StrictMode, null,
      h(Profiler, { id: "bfs-comparison", onRender: () => { if (observedCommits) observedCommits.push(snapshot()); } },
        h(Probe, { commits }, element)))));
  }
  const render = (patch = {}, commits = null) => mount(h(Comparison, { ...initial, ...patch }), commits);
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
  async function bfs(records = retained, visibleRows = records, patch = {}) {
    await render({ records, visibleRows, ...patch });
    await chooseFamily("bfs");
  }
  async function pair(a = first, b = second) {
    await select(selects()[0], id(a));
    assert.equal(table(), null);
    await select(selects()[1], id(b));
    assert(table());
  }
  function cleared() { assert.equal(table(), null); assert(values().every(value => value === "")); }
  function assertRadioStructure() {
    assert.deepEqual(radios().map(radio => radio.value), familyOrder);
    assert.equal(radios().length, 3);
    assert(radios().every(radio => radio.name && radio.name === radios()[0].name && radio.type === "radio"));
    assert.equal(region().querySelector("legend").textContent, "Comparison algorithm");
    assert(radios().every(radio => radio.closest("fieldset") === region().querySelector("fieldset") && radio.labels.length === 1));
  }
  async function rejected(record, visible = record) {
    await reset();
    await bfs([first, record], [first, visible]);
    assert.equal(selects().length, 0);
    cleared();
  }
  async function run(name, check) {
    try { await check(); cases.push(name); }
    catch (error) { console.error("Scope 8G case failed:", name); throw error; }
  }

  await run("exact native three-choice family group, default and prior Degree/CC behavior", async () => {
    await render();
    assertRadioStructure(); assert.equal(family(), "degree_distribution");
    assert.equal(region().getAttribute("aria-labelledby"), region().querySelector("h4").id);
    assert.deepEqual(options(), [degreeA, degreeB].map(id));
    await pair(degreeA, degreeB);
    assert.deepEqual(recorded("Mean incidence degree"), [degreeA, degreeB].map(r => String(r.payload.data.avg)));
    assert.deepEqual(recorded("Vertex count"), [degreeA, degreeB].map(r => String(r.payload.data.totalVertices)));
    await chooseFamily("connected_components"); cleared();
    assert.deepEqual(options(), [ccA, ccB].map(id));
    await pair(ccA, ccB);
    assert.deepEqual(recorded("Component count"), ["2", "1"]);
    assert.deepEqual([...cells("Recorded component sizes")[0].querySelectorAll("li")].map(li => li.textContent),
      ccA.payload.data.components.map(c => String(c.size)));
    const invalidCc = clone(ccA);
    invalidCc.recordId = uuid(nextId++);
    invalidCc.payload.data.components[1].id = invalidCc.payload.data.components[0].id;
    const sealedCc = await reseal(invalidCc);
    await validateHistoryRecord(sealedCc, projectA);
    await render({ records: [ccA, sealedCc], visibleRows: [ccA, sealedCc] }); cleared();
    assert.equal(selects().length, 0);
    await render(); await chooseFamily("bfs");
    assert.deepEqual(options(), [first, second, connected].map(id)); cleared();
  });

  await run("producer BFS same/different starts, connected/disconnected/singleton and historical semantics", async () => {
    await reset(); await bfs([first, second, connected, singleton]); await pair();
    assert.equal(region().querySelector("h4").textContent, "Compare Breadth-First Search results");
    assert.equal(table().getAttribute("aria-label"), "Recorded Breadth-First Search comparison");
    assert.deepEqual([...table().querySelectorAll("thead th")].map(th => [th.scope, th.textContent]), [["col", "Recorded field"], ["col", "Result A"], ["col", "Result B"]]);
    assert([...table().querySelectorAll("tbody th")].every(th => th.scope === "row"));
    assert.deepEqual(recorded(rowStart), ['"A"', '"C"']);
    assert.deepEqual(recorded(rowReached), ["5", "5"]);
    assert.deepEqual(recorded(rowTotal), ["7", "7"]);
    assert.deepEqual(visits(0), [{ label: '"A"', distance: "Distance: 0" }, { label: '"B"', distance: "Distance: 1" },
      { label: '"C"', distance: "Distance: 1" }, { label: '"D"', distance: "Distance: 2" }, { label: '"E"', distance: "Distance: 2" }]);
    assert.deepEqual([...region().querySelectorAll("ol")].map(list => list.getAttribute("aria-label")), ["Recorded visits for Result A", "Recorded visits for Result B"]);
    assert.deepEqual(recorded("Recorded graph type"), ["Hypergraph", "DynamicHypergraph"]);
    assert.deepEqual(recorded("Preview input"), ["No", "Yes"]);
    assert.deepEqual(recorded("Record ID"), [first.recordId, second.recordId]);
    assert.deepEqual(recorded("Completed"), [first.completedAt, second.completedAt]);
    assert.deepEqual(recorded("Origin"), ["Local", "Local"]);
    assert.match(region().textContent, /unit co-membership hops from that result's recorded start vertex/);
    assert.match(region().textContent, /do not identify corresponding vertices/);
    const headers = [...table().querySelectorAll("tbody th")].map(th => th.textContent);
    assert.deepEqual(headers, [rowStart, rowReached, rowTotal, rowVisits, "Completed", "Record ID", "Origin", "Preview input", "Recorded graph type"]);
    await click(button("Clear comparison")); await pair(first, connected);
    assert.deepEqual(recorded(rowStart), ['"A"', '"A"']);
    assert.deepEqual(recorded(rowReached), ["5", "3"]);
    await click(button("Clear comparison")); await pair(first, singleton);
    assert.deepEqual(visits(1), [{ label: '"solo"', distance: "Distance: 0" }]);
    assert.deepEqual(recorded(rowReached), ["5", "1"]);
    await rejected(absent); // Pure producer returned no traversal; this is not a native UI Run.
  });

  await run("visible tuple is distinct from canonical content, exact owner, ready status, duplicate identities", async () => {
    let getterCalls = 0;
    const projection = { recordId: second.recordId, projectId: second.projectId, sha256: second.sha256 };
    Object.defineProperty(projection, "payload", { get() { getterCalls++; throw Error("projection payload read"); } });
    await reset(); await bfs([first, second], [first, projection]); await pair();
    assert.equal(getterCalls, 0);
    assert.deepEqual(recorded(rowStart), ['"A"', '"C"']);
    for (const [records, visible] of [
      [[first, second], [first, { ...projection, sha256: "f".repeat(64) }]],
      [[first, second], [first, { ...projection, projectId: projectB }]],
      [[first, { ...second, projectId: projectB }], [first, second]],
      [[first, second, second], [first, second]],
      [[first, second], [first, second, second]],
      [[first, second, { ...ccA, recordId: second.recordId }], [first, second]],
      [[first, second], [first, second, { ...degreeA, recordId: second.recordId }]],
      [[first, second], [first]],
    ]) {
      await reset(); await bfs(records, visible); assert.equal(selects().length, 0); cleared();
    }
    await bfs([first, second], [first, second], { projectId: "" }); cleared();
    await bfs([first, second], [first, second], { projectId: projectB }); cleared();
    await bfs([first, second]); await select(selects()[0], id(first));
    assert([...selects()[1].options].find(option => option.value === id(first)).disabled);
    await select(selects()[1], id(first)); assert.equal(table(), null);
    assert.deepEqual(values(), [id(first), ""]);
  });

  await run("resealed mandatory FIFO contradiction, positive countercontrol and serialization independent", async () => {
    // Both records satisfy the upstream generic traversal schema.
    await validateHistoryRecord(positive, projectA);
    await validateHistoryRecord(invalidFifo, projectA);
    admitted.push("FIFO parent indices 0,0,2,1");
    const before = JSON.stringify(invalidFifo);
    await rejected(invalidFifo);
    assert.equal(JSON.stringify(invalidFifo), before);

    // R03: distinguish retained-record admission, actual envelope/ledger
    // admission, ordinary inspection and standalone portable rebase from
    // the stricter comparison predicate. Use the real store with the existing
    // isolated transactional IndexedDB fixture; no validator is replaced.
    const resealed = await reseal(clone(invalidFifo));
    assert.equal(stableStringify(resealed), stableStringify(invalidFifo));
    assert.equal(resealed.resultSha256, await historyDigest(resealed.payload));
    const completion = clone(resealed);
    delete completion.sha256;
    delete completion.completionSha256;
    delete completion.projectRevisionAtCapture;
    assert.equal(resealed.completionSha256, await historyDigest(completion));
    const recordBody = clone(resealed);
    delete recordBody.sha256;
    assert.equal(resealed.sha256, await historyDigest(recordBody));
    const envelopeRecords = [first, second, resealed];
    const ledger = envelopeRecords.map(record => ({ id: record.recordId, digest: record.completionSha256 }));
    const admittedEnvelope = await verifyHistoryEnvelope(await sealHistoryEnvelope(projectA, 1, envelopeRecords, ledger), projectA);
    assert.equal(stableStringify(admittedEnvelope.seen), stableStringify(ledger));
    assert.equal(stableStringify(admittedEnvelope.records.find(r => r.recordId === resealed.recordId)), stableStringify(resealed));

    async function inspectAndExclude(envelope, excludedId) {
      const verified = await verifyHistoryEnvelope(envelope, envelope.projectId);
      const excluded = verified.records.find(record => record.recordId === excludedId);
      assert(excluded);
      const originalEnvelope = stableStringify(verified);
      const originalRecord = stableStringify(excluded);
      const controls = verified.records.filter(record => record.recordId !== excludedId);
      assert.equal(controls.length, 2);
      await reset();
      await mount(h(Panel, { history: {
        projectId: verified.projectId, status: "ready", records: verified.records,
        inputDigest: null, message: "Retained historical results.",
      } }));
      const rows = [...verified.records].reverse();
      const list = [...host.querySelectorAll(".analysis-history__list button")];
      assert.equal(list.length, rows.length);
      await click(list[rows.findIndex(record => record.recordId === excludedId)]);
      assert(inspection());
      assert.equal(stableStringify(JSON.parse(inspection().querySelector('[aria-label="Historical outcome"]').textContent)),
        stableStringify(excluded.payload.data));
      assert.match(inspection().textContent, excluded.provenance.origin === "IMPORTED" ? /execution origin is unverified/ : /local completed analysis/);
      await chooseFamily("bfs");
      assert.deepEqual(new Set(options()), new Set(controls.map(id)));
      assert(!options().includes(id(excluded)));
      await pair(...controls);
      assert.equal(stableStringify(JSON.parse(inspection().querySelector('[aria-label="Historical outcome"]').textContent)),
        stableStringify(excluded.payload.data));
      assert.equal(stableStringify(verified.records.find(r => r.recordId === excludedId)), originalRecord);
      assert.equal(stableStringify(verified), originalEnvelope);
    }

    await inspectAndExclude(admittedEnvelope, resealed.recordId);
    const sourceStore = setup(), targetStore = setup();
    try {
      let project = await sourceStore.store.createProject(projectA);
      for (const record of admittedEnvelope.records) {
        const receipt = await sourceStore.store.mutateAnalysisHistory(projectA, project.revision, { kind: "append", record });
        assert.equal(receipt.status, "committed");
        project = receipt.manifest;
      }
      const stored = (await sourceStore.store.readAnalysisHistory(projectA)).envelope;
      const storedInvalid = stored.records.find(r => r.recordId === resealed.recordId);
      assert(storedInvalid);
      assert.equal(storedInvalid.completionSha256, resealed.completionSha256);
      assert.equal(storedInvalid.resultSha256, resealed.resultSha256);
      await inspectAndExclude(stored, storedInvalid.recordId);
      const sourceBefore = storeValues(sourceStore);
      const portable = await exportAnalysisHistory(sourceStore.store, projectA);
      const decoded = await decodeHistoryPortable(portable.bytes);
      assert.equal(decoded.fileSha256, portable.sha256);
      assert.equal(decoded.value.sourceProjectId, projectA);
      assert.equal(stableStringify(decoded.value.records), stableStringify(stored.records));
      const stage = await stageAnalysisHistory(portable.bytes);
      assert.equal(stage.recordCount, 3);
      const imported = await targetStore.store.importAnalysisHistory(stage);
      assert.equal(imported.status, "committed");
      assert.notEqual(imported.projectId, projectA);
      const rebased = await verifyHistoryEnvelope((await targetStore.store.readAnalysisHistory(imported.projectId)).envelope, imported.projectId);
      const rebasedInvalid = rebased.records.find(r => r.provenance.sourceRecordId === storedInvalid.recordId);
      assert(rebasedInvalid);
      assert.notEqual(rebasedInvalid.recordId, storedInvalid.recordId);
      assert.equal(rebasedInvalid.provenance.origin, "IMPORTED");
      assert.equal(rebasedInvalid.provenance.sourceProjectId, projectA);
      assert.equal(rebasedInvalid.provenance.sourceRecordSha256, storedInvalid.sha256);
      assert.equal(rebasedInvalid.resultSha256, storedInvalid.resultSha256);
      assert.equal(stableStringify(rebasedInvalid.payload), stableStringify(storedInvalid.payload));
      assert.deepEqual(rebased.seen.map(e => [e.id, e.digest]), rebased.records.map(r => [r.recordId, r.completionSha256]));
      await inspectAndExclude(rebased, rebasedInvalid.recordId);
      assert.equal(storeValues(sourceStore), sourceBefore);
      assert.equal(stableStringify((await sourceStore.store.readAnalysisHistory(projectA)).envelope), stableStringify(stored));
      assert.equal(JSON.stringify(invalidFifo), before);
    } finally {
      await sourceStore.store.close();
      await targetStore.store.close();
    }

    const shuffled = clone(positive);
    shuffled.payload.data.distances.mapEntries.reverse();
    shuffled.payload.data.edgesUsed.reverse();
    shuffled.recordId = uuid(nextId++);
    const shuffledRecord = await reseal(shuffled);
    await validateHistoryRecord(shuffledRecord, projectA);
    const siblingOrder = await sealedData(traversalData("A", ["A", "C", "B", "E", "D"], [0, 1, 1, 2, 2],
      [{ from: "A", to: "C" }, { from: "A", to: "B" }, { from: "C", to: "E" }, { from: "B", to: "D" }]));
    await validateHistoryRecord(siblingOrder, projectA);
    await reset(); await bfs([positive, shuffledRecord, siblingOrder]); await pair(positive, shuffledRecord);
    assert.deepEqual(visits(0), visits(1));
    await click(button("Clear comparison")); await pair(positive, siblingOrder);
    assert.deepEqual(visits(1).map(v => v.label), ['"A"', '"C"', '"B"', '"E"', '"D"']);
  });

  await run("resealed visit/count/map/edge negatives classify upstream admission and rejection", async () => {
    const mutations = [
      ["duplicate visit ID", true, d => { d.visitOrder[2] = d.visitOrder[1]; }],
      ["blank visit", true, d => { d.visitOrder[1] = " "; }],
      ["nonstring visit", false, d => { d.visitOrder[1] = 9; }],
      ["root not first", true, d => { [d.visitOrder[0], d.visitOrder[1]] = [d.visitOrder[1], d.visitOrder[0]]; }],
      ["reached mismatch", false, d => { d.reached--; }],
      ["negative reached", false, d => { d.reached = -1; }],
      ["fractional reached", false, d => { d.reached = 1.25; }],
      ["unsafe reached", false, d => { d.reached = Number.MAX_SAFE_INTEGER + 1; }],
      ["total below reached", false, d => { d.total = d.reached - 1; }],
      ["negative total", false, d => { d.total = -1; }],
      ["fractional total", false, d => { d.total = 9.5; }],
      ["unsafe total", false, d => { d.total = Number.MAX_SAFE_INTEGER + 1; }],
      ["zero reached with visits", false, d => { d.reached = 0; }],
      ["map wrong representation", false, d => { d.distances = []; }],
      ["duplicate distance key", false, d => { d.distances.mapEntries[1][0] = "A"; }],
      ["missing distance", true, d => { d.distances.mapEntries.pop(); }],
      ["extra distance", true, d => { d.distances.mapEntries.push(["unreached", 3]); }],
      ["unknown distance key", true, d => { d.distances.mapEntries[1][0] = "unreached"; }],
      ["nonstring distance key", false, d => { d.distances.mapEntries[1][0] = 2; }],
      ["malformed distance tuple", false, d => { d.distances.mapEntries[1].push(0); }],
      ["fraction distance", true, d => { d.distances.mapEntries[1][1] = 0.5; }],
      ["negative distance", false, d => { d.distances.mapEntries[1][1] = -1; }],
      ["unsafe distance", true, d => { d.distances.mapEntries[1][1] = Number.MAX_SAFE_INTEGER + 1; }],
      ["encoded Infinity", true, d => { d.distances.mapEntries[1][1] = { number: "Infinity" }; }],
      ["root distance nonzero", true, d => { d.distances.mapEntries[0][1] = 1; }],
      ["nonroot distance zero", true, d => { d.distances.mapEntries[1][1] = 0; }],
      ["distance over reached minus one", true, d => { d.distances.mapEntries[4][1] = 5; }],
      ["distance level decrease", true, d => { d.distances.mapEntries[3][1] = 3; }],
      ["missing discovery edge", true, d => { d.edgesUsed.pop(); }],
      ["surplus discovery edge", true, d => { d.edgesUsed.push({ from: "A", to: "E" }); }],
      ["duplicate discovery child", true, d => { d.edgesUsed[1].to = "B"; }],
      ["incoming root", true, d => { d.edgesUsed[0].to = "A"; }],
      ["self edge", true, d => { d.edgesUsed[0].from = "B"; }],
      ["unknown parent", true, d => { d.edgesUsed[0].from = "not-visited"; }],
      ["unknown child", true, d => { d.edgesUsed[0].to = "not-visited"; }],
      ["parent later in visit order", true, d => { d.edgesUsed[0].from = "E"; }],
      ["wrong distance step", true, d => { d.edgesUsed[2].from = "A"; }],
      ["nonstring endpoint", false, d => { d.edgesUsed[0].from = 1; }],
      ["unexpected edge property", false, d => { d.edgesUsed[0].weight = 2; }],
    ];
    for (const [name, upstreamAdmits, mutate] of mutations) {
      const record = clone(positive);
      mutate(record.payload.data);
      const sealed = await reseal(record);
      if (upstreamAdmits) { await validateHistoryRecord(sealed, projectA); admitted.push(name); }
      else { await assert.rejects(() => validateHistoryRecord(sealed, projectA)); upstreamRejected.push(name); }
      const before = JSON.stringify(sealed);
      await rejected(sealed);
      assert.equal(JSON.stringify(sealed), before, name);
    }
    for (const [name, upstreamAdmits, mutate] of [
      ["start mismatch", false, r => { r.parameters.startVertex = "B"; }],
      ["matching missing root", true, r => { r.parameters.startVertex = "missing"; r.payload.data.startVertex = "missing"; }],
      ["blank start", true, r => { r.parameters.startVertex = " "; r.payload.data.startVertex = " "; }],
      ["null start", true, r => { r.parameters.startVertex = null; r.payload.data.startVertex = null; }],
      ["non-null target", true, r => { r.parameters.targetVertex = "D"; }],
    ]) {
      const record = clone(positive);
      mutate(record);
      const sealed = await reseal(record);
      if (upstreamAdmits) { await validateHistoryRecord(sealed, projectA); admitted.push(name); }
      else { await assert.rejects(() => validateHistoryRecord(sealed, projectA)); upstreamRejected.push(name); }
      await rejected(sealed);
    }
  });

  await run("controlled defensive metadata, dense arrays, accessors, cycles and failed reflection", async () => {
    let getterCalls = 0;
    const getter = (object, key) => Object.defineProperty(object, key, { enumerable: true, configurable: true,
      get() { getterCalls++; throw Error("controlled getter executed"); } });
    const injections = [
      ["wrong schema", r => { r.schemaVersion = 2; }],
      ["wrong state", r => { r.status = "running"; }],
      ["wrong family", r => { r.algorithm = "dfs"; }],
      ["wrong label", r => { r.label = "Depth-First Search"; }],
      ["wrong analysis type", r => { r.analysisType = "HYPERGRAPH_MOTIF"; }],
      ["wrong backend", r => { r.execution.backend = "CUDA_STATIC"; }],
      ["CPU runtime metadata", r => { r.execution.runtimeVersion = "runtime"; }],
      ["CPU device metadata", r => { r.execution.deviceName = "device"; }],
      ["CPU compiler metadata", r => { r.execution.compilerVersion = "compiler"; }],
      ["extra execution field", r => { r.execution.unexpected = "extra"; }],
      ["invalid record id", r => { r.recordId = "invalid"; }],
      ["invalid owner", r => { r.projectId = projectB; }],
      ["invalid record digest", r => { r.sha256 = "bad"; }],
      ["invalid result digest", r => { r.resultSha256 = "bad"; }],
      ["invalid completion digest", r => { r.completionSha256 = "bad"; }],
      ["invalid capture revision", r => { r.projectRevisionAtCapture = 0; }],
      ["invalid chronology", r => { r.completedAt = "2020-11-01T00:00:00.000Z"; }],
      ["invalid timestamp", r => { r.createdAt = "not a time"; }],
      ["invalid graph id", r => { r.input.graphId = 1; }],
      ["invalid graph revision", r => { r.input.graphVersion = -1; }],
      ["invalid graph type", r => { r.input.graphType = "Graph"; }],
      ["invalid graph fingerprint", r => { r.input.graphFingerprint = null; }],
      ["invalid workspace publication", r => { r.input.workspacePublicationRevision = -1; }],
      ["invalid source digest", r => { r.input.sourceDigest = "bad"; }],
      ["invalid preview", r => { r.input.preview = "false"; }],
      ["origin spoof", r => { r.provenance.origin = "TRUSTED"; }],
      ["local with imported source", r => { r.provenance.sourceProjectId = projectB; }],
      ["incomplete imported provenance", r => { r.provenance.origin = "IMPORTED"; }],
      ["malformed imported source hash", r => { r.provenance = { origin: "IMPORTED", sourceProjectId: projectB,
        sourceRecordId: uuid(999), sourceRecordSha256: "bad", sourceProjectRevision: 1, nativeRequestDigest: null }; }],
      ["invalid imported source revision", r => { r.provenance = { origin: "IMPORTED", sourceProjectId: projectB,
        sourceRecordId: uuid(999), sourceRecordSha256: "a".repeat(64), sourceProjectRevision: -1, nativeRequestDigest: null }; }],
      ["invalid CPU provenance digest", r => { r.provenance.nativeRequestDigest = "bad"; }],
      ["null parameter object", r => { r.parameters = null; }],
      ["overbound root", r => { const start = "r".repeat(513); r.parameters.startVertex = start; r.payload.data = starData(start, ["C"]); }],
      ["root C0 control", r => { const start = "A\tB"; r.parameters.startVertex = start; r.payload.data = starData(start, ["C"]); }],
      ["extra parameter", r => { r.parameters.unexpected = 1; }],
      ["wrong kind", r => { r.payload.kind = "MOTIF_COUNTS"; }],
      ["wrong payload schema", r => { r.payload.schemaVersion = 2; }],
      ["wrong nested family", r => { r.payload.data.algorithm = "dfs"; }],
      ["extra payload data key", r => { r.payload.data.extra = true; }],
      ["null data", r => { r.payload.data = null; }],
      ["null visit order", r => { r.payload.data.visitOrder = null; }],
      ["sparse visits", r => { delete r.payload.data.visitOrder[1]; }],
      ["sparse map", r => { delete r.payload.data.distances.mapEntries[1]; }],
      ["sparse map pair", r => { delete r.payload.data.distances.mapEntries[1][0]; }],
      ["sparse edges", r => { delete r.payload.data.edgesUsed[0]; }],
      ["null edge", r => { r.payload.data.edgesUsed[0] = null; }],
      ["extra array property", r => { r.payload.data.visitOrder.extra = 1; }],
      ["non-enumerable visit", r => { Object.defineProperty(r.payload.data.visitOrder, "1", { enumerable: false }); }],
      ["nonfinite distance", r => { r.payload.data.distances.mapEntries[1][1] = Infinity; }],
      ["NaN distance", r => { r.payload.data.distances.mapEntries[1][1] = NaN; }],
      ["prototype object", r => { Object.setPrototypeOf(r.payload.data.edgesUsed[0], new Date()); }],
      ["exotic map", r => { r.payload.data.distances = new Map(); }],
      ["cycle", r => { r.payload.data.loop = r.payload.data; }],
      ["unsafe nested property", r => { Object.defineProperty(r.payload.data, "__proto__", { value: {}, enumerable: true }); }],
      ["symbol field", r => { r.payload.data[Symbol("probe")] = 1; }],
      ["record ID accessor", r => getter(r, "recordId")],
      ["algorithm accessor", r => getter(r, "algorithm")],
      ["payload accessor", r => getter(r, "payload")],
      ["root accessor", r => getter(r.parameters, "startVertex")],
      ["visit accessor", r => getter(r.payload.data.visitOrder, "1")],
      ["distance pair accessor", r => getter(r.payload.data.distances.mapEntries[1], "1")],
      ["edge accessor", r => getter(r.payload.data.edgesUsed[0], "to")],
      ["metadata accessor", r => getter(r.input, "graphFingerprint")],
      ["toJSON accessor", r => getter(r.payload.data, "toJSON")],
      ["overbound array", r => { r.payload.data.visitOrder = Array(10001).fill("X"); }],
      ["overbound stored string", r => { r.payload.data = starData("A", ["x".repeat(60001)]); }],
      ["overbound depth", r => { let cursor = r.input.contentSha256 = {}; for (let i = 0; i < 22; i++) cursor = cursor.next = {}; }],
      ["overbound nodes", r => { r.payload.data = starData("A", Array.from({ length: 4400 }, (_, i) => "n" + i)); }],
    ];
    for (const [name, mutate] of injections) {
      const record = clone(positive);
      mutate(record);
      await rejected(record);
      controlled.push(name);
    }
    await rejected(new Proxy(clone(positive), { ownKeys() { throw Error("controlled reflection failure"); } }));
    controlled.push("failed reflection");
    assert.equal(getterCalls, 0);
    for (const collection of [[first, , positive], Object.assign([first, positive], { extra: true }), Array(25).fill(first)]) {
      await reset(); await bfs(collection); assert.equal(selects().length, 0);
    }
    const distinct = [];
    for (let i = 0; i < 25; i++) distinct.push(await sealedData(starData("root", ["child"])));
    await reset(); await bfs(distinct.slice(0, 24));
    assert.equal(options().length, 24);
    await bfs(distinct); assert.equal(selects().length, 0);
    const accessed = [first, positive]; getter(accessed, "1");
    await reset(); await bfs(accessed); assert.equal(selects().length, 0);
    assert.equal(getterCalls, 0);
  });

  await run("retained byte and node bounds, collection bounds, genuine large disconnected total", async () => {
    const large = await sealedData(starData("root", Array.from({ length: 1900 }, (_, i) => "v" + String(i).padStart(27, "0")), 25000));
    await validateHistoryRecord(large, projectA);
    const bytes = new TextEncoder().encode(JSON.stringify(large)).byteLength;
    assert(bytes > HISTORY_LIMITS.recordBytes * 0.8 && bytes < HISTORY_LIMITS.recordBytes, String(bytes));
    await reset(); await bfs([first, large]); await pair(first, large);
    assert.deepEqual(recorded(rowTotal), ["7", "25000"]);
    assert.equal(visits(1).length, 12);
    assert.match(cells(rowVisits)[1].textContent, /1889 more recorded visits omitted/);
    // A valid retained record can exceed the tighter capture-time 20,000-node
    // budget. It remains within the retained record's 30,000 nodes.
    const retainedOnly = await sealedData(starData("root", Array.from({ length: 3000 }, (_, i) => "r" + i)));
    await validateHistoryRecord(retainedOnly, projectA);
    await reset(); await bfs([first, retainedOnly]); await pair(first, retainedOnly);
    assert.deepEqual(recorded(rowReached), ["5", "3001"]);
    assert.match(cells(rowVisits)[1].textContent, /2989 more recorded visits omitted/);
    const overBytes = clone(large);
    overBytes.payload.data = starData("A", ["x".repeat(59999), "y".repeat(59999)]);
    await rejected(overBytes);
    const nodeCollection = [];
    for (let i = 0; i < 5; i++) {
      const record = clone(large); record.recordId = uuid(nextId++);
      const sealed = await reseal(record); await validateHistoryRecord(sealed, projectA); nodeCollection.push(sealed);
    }
    // Many individually valid small and medium records exceed the eligible
    // envelope's aggregate node bound before its byte bound.
    await reset(); await bfs(nodeCollection); assert.equal(selects().length, 0);
    const byteCollection = [];
    for (let i = 0; i < 12; i++) {
      const sealed = await sealedData(starData("A", ["v" + "x".repeat(58999)]));
      await validateHistoryRecord(sealed, projectA); byteCollection.push(sealed);
    }
    assert(byteCollection.reduce((sum, r) => sum + new TextEncoder().encode(JSON.stringify(r)).byteLength, 0) > HISTORY_LIMITS.projectBytes);
    await reset(); await bfs(byteCollection); assert.equal(selects().length, 0);
  });

  await run("stored order, 12/13 omission boundary, imported origin and source metadata", async () => {
    const twelve = await makeBfs(chain(12), "v00");
    const thirteen = await makeBfs(chain(13), "v00", { owner: projectB, graphType: "DynamicHypergraph", preview: true });
    const imported = (await rebasePortableHistory([thirteen], projectB, projectA, 1)).records[0];
    await validateHistoryRecord(imported, projectA);
    await reset(); await bfs([twelve, imported]); await pair(twelve, imported);
    assert.equal(visits(0).length, 12); assert.equal(visits(1).length, 12);
    for (const [side, record] of [twelve, imported].entries()) {
      assert.deepEqual(visits(side).map(entry => entry.label), record.payload.data.visitOrder.slice(0, 12).map(v => '"' + v + '"'));
      assert.deepEqual(visits(side).map(entry => entry.distance), record.payload.data.visitOrder.slice(0, 12).map((_, i) => "Distance: " + i));
    }
    assert(!cells(rowVisits)[0].textContent.includes("omitted"));
    assert.match(cells(rowVisits)[1].textContent, /1 more recorded visits omitted/);
    assert.deepEqual(recorded("Origin"), ["Local", "Imported / unverified"]);
    assert.deepEqual(recorded("Recorded graph type"), ["Hypergraph", "DynamicHypergraph"]);
    assert.deepEqual(recorded("Preview input"), ["No", "Yes"]);
    assert.equal(recorded("Record ID")[1], imported.recordId);
    assert.notEqual(imported.recordId, thirteen.recordId);
    assert.match(region().textContent, /Recorded input digests Differ/);
  });

  await run("digest Match, Differ and defensive Unavailable without changing storage admission", async () => {
    const otherOwner = await makeBfs(disjointMemberships, "A", { owner: projectB });
    const rebased = (await rebasePortableHistory([otherOwner], projectB, projectA, 1)).records[0];
    await reset(); await bfs([first, rebased]); await pair(first, rebased);
    assert.match(region().textContent, /Recorded input digests Match/);
    await reset(); await bfs([first, connected]); await pair(first, connected);
    assert.match(region().textContent, /Recorded input digests Differ/);
    for (const digest of [undefined, null, "bad", "A".repeat(64), 42, { wrong: "digest" }]) {
      const a = clone(first), b = clone(second);
      if (digest === undefined) { delete a.input.contentSha256; b.input.contentSha256 = undefined; }
      else { a.input.contentSha256 = digest; b.input.contentSha256 = digest; }
      await reset(); await bfs([a, b]); await pair(a, b);
      assert.match(region().textContent, /Recorded input digests Unavailable/);
      assert.match(region().textContent, /does not authenticate authorship or execution/);
      controlled.push("invalid digest defensive Unavailable");
    }
  });

  await run("all frozen Unicode escaping vectors and explicit whole-token abbreviation", async () => {
    const emoji = "\u{1F600}";
    const vectors = [
      ["A B", '"A\\u0020B"'],
      ["A\tB", '"A\\u0009B"'],
      ["a\\b", '"a\\\\b"'],
      ['a"b\'', '"a\\"b\\\'"'],
      ["A\u202EB", '"A\\u202EB"'],
      ["A\u200DB", '"A\\u200DB"'],
      ["A\u{E0100}B", '"A\\u{0E0100}B"'],
      ["\uD800", '"\\uD800"'],
      ["\\u0020", '"\\\\u0020"'],
      ["x".repeat(158), '"' + "x".repeat(158) + '"'],
      ["x".repeat(159), '"' + "x".repeat(144) + '"' + suffix],
      ["x".repeat(143) + " " + "x".repeat(11), '"' + "x".repeat(143) + '"' + suffix],
      [emoji, '"' + emoji + '"'],
      ["\uDC00", '"\\uDC00"'],
      ["A\u007FB", '"A\\u007FB"'],
      ["A\u00A0B", '"A\\u00A0B"'],
      ["A\u200FB", '"A\\u200FB"'],
      ["A\uFEFFB", '"A\\uFEFFB"'],
      ["x".repeat(143) + emoji + "y".repeat(16), '"' + "x".repeat(143) + emoji + '"' + suffix],
      ["x".repeat(144) + emoji + "z".repeat(16), '"' + "x".repeat(144) + '"' + suffix],
      ["<comparison-probe>", '"<comparison-probe>"'],
    ];
    for (let offset = 0; offset < vectors.length; offset += 11) {
      const batch = vectors.slice(offset, offset + 11);
      const row = await sealedData(starData("root", batch.map(([raw]) => raw)));
      await validateHistoryRecord(row, projectA);
      await reset(); await bfs([first, row]); await pair(first, row);
      const labels = [...cells(rowVisits)[1].querySelectorAll("bdi")];
      assert.deepEqual(labels.map(node => node.textContent), ['"root"', ...batch.map(([, expected]) => expected)]);
      assert(labels.every(node => node.dir === "ltr" && [...node.textContent].length <= 160));
      assert(labels.every(node => !node.hasAttribute("title") && !node.hasAttribute("aria-label") && !node.querySelector("*")));
      assert(!cells(rowVisits)[1].querySelector("comparison-probe"));
      assert.equal(row.payload.data.visitOrder.length, batch.length + 1);
    }
    const rootLabel = "R" + " ".repeat(510) + "Z";
    const completeRoot = '"' + "R" + "\\u0020".repeat(510) + "Z" + '"';
    const longRoot = await sealedData(starData(rootLabel, ["child"]));
    await validateHistoryRecord(longRoot, projectA);
    await reset(); await bfs([first, longRoot]); await pair(first, longRoot);
    assert.equal(recorded(rowStart)[1], completeRoot);
    assert.equal(cells(rowStart)[1].querySelector("bdi").dir, "ltr");
    assert.equal(visits(1)[0].label, '"' + "R" + "\\u0020".repeat(23) + '"' + suffix);
    assert([...visits(1)[0].label].length <= 160);
    assert.equal(region().querySelectorAll("[title]").length, 0);
    const longVisit = await sealedData(starData("root", ["z".repeat(59999)]));
    await validateHistoryRecord(longVisit, projectA);
    await reset(); await bfs([first, longVisit]); await pair(first, longVisit);
    assert.equal(visits(1)[1].label, '"' + "z".repeat(144) + '"' + suffix);
    assert(!region().textContent.includes(longVisit.payload.data.visitOrder[1]));
    assert(!region().innerHTML.includes(longVisit.payload.data.visitOrder[1]));
  });

  await run("same-render three-family lifecycle, changed tuple sets and no restored choice resurrection", async () => {
    await reset(); await bfs(); await pair();
    observedCommits = [];
    await chooseFamily("connected_components"); cleared();
    assert(observedCommits.length && observedCommits.every(state => !state.table && state.choices.every(v => v === "")));
    observedCommits = null;
    await pair(ccA, ccB);
    await chooseFamily("bfs"); cleared(); await pair();
    await chooseFamily("degree_distribution"); cleared();
    await chooseFamily("bfs"); cleared(); await pair();
    const reordered = [connected, second, first, { ...degreeA, sha256: "c".repeat(64) }, degreeB, ccA, ccB];
    await render({ records: reordered, visibleRows: reordered }); assert.deepEqual(values(), [id(first), id(second)]);
    for (const records of [
      [first, { ...second, sha256: "f".repeat(64) }, connected],
      [first, second],
      [first, second, connected, singleton],
      [first, second, { ...ccA, recordId: second.recordId }],
    ]) {
      const commits = [];
      await render({ records, visibleRows: records }, commits);
      assert(commits.length && commits.every(state => !state.table && state.choices.every(value => value === "")));
      await render(); cleared(); await pair();
    }
    await render({ visibleRows: [first, second] }); cleared();
    await render(); cleared(); await pair();
    for (const pending of ["loading", "writing", "error"]) {
      const commits = [];
      await render({ status: pending }, commits);
      assertRadioStructure(); assert.equal(family(), "bfs");
      assert(commits.length && commits.every(state => !state.table && !state.choices.length));
      assert.match(status(), /not ready/);
      await render(); cleared(); await pair();
    }
    await render({ projectId: projectB, records: [], visibleRows: [] });
    assertRadioStructure(); assert.equal(family(), "degree_distribution"); cleared();
    await render(); assert.equal(family(), "degree_distribution"); cleared();
    await chooseFamily("bfs"); await pair(); await reset(); await render(); assert.equal(family(), "degree_distribution"); cleared();
  });

  await run("last-ready supplied snapshot remains descriptive until changed rows arrive", async () => {
    await reset(); await bfs(); await pair();
    await render({ records: [...retained], visibleRows: [...retained] });
    assert.deepEqual(values(), [id(first), id(second)]);
    assert.match(region().textContent, /Read-only historical snapshot data/);
    await render({ records: retained.filter(record => record !== first), visibleRows: retained.filter(record => record !== first) });
    cleared(); await render(); cleared();
  });

  const effects = [];
  const initialRecords = JSON.stringify(retained);
  const syntheticState = { graph: "same", workspace: "same", memory: "same", preferences: "same", actionAuthority: "same" };
  const originalState = JSON.stringify(syntheticState);
  function instrument(target, key, descriptor) {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, ...descriptor });
    restores.push(() => { if (previous) Object.defineProperty(target, key, previous); else delete target[key]; });
  }
  const fakeIdb = { open: () => { effects.push("idb-open"); return { put: () => effects.push("idb-write") }; } };
  for (const target of [globalThis, window]) {
    instrument(target, "indexedDB", { get: () => { effects.push("idb-access"); return fakeIdb; } });
    instrument(target, "fetch", { value: async () => { effects.push("network"); return new Response(null, { status: 204 }); } });
    for (const key of ["localStorage", "sessionStorage", "XMLHttpRequest", "WebSocket"]) {
      instrument(target, key, { get: () => { effects.push(key); return {}; } });
    }
  }
  const coordinator = {
    review: async command => { effects.push("review:" + command.kind); return { command }; },
    commitReview: async review => { effects.push("commit:" + review.command.kind); globalThis.indexedDB.open("test").put("control"); },
  };
  const history = { ...initial, inputDigest: first.input.contentSha256, coordinator, message: "Historical results available." };
  const actions = { confirm: async () => { effects.push("confirm"); return true; }, onRerun: async record => { effects.push("rerun:" + record.recordId); await fetch("/test-control"); } };
  const panel = (patch = {}, commits = null) => mount(h(Panel, { history: { ...history, ...patch }, ...actions }), commits);
  async function query(value) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(search(), value);
      search().dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  }

  await run("R01 strict identity descriptor reflection fails the entire BFS selection closed", async () => {
    let reflectionFailures = 0, getterCalls = 0;
    const extra = clone(ccA);
    const accessor = { ...extra };
    Object.defineProperty(accessor, "recordId", { enumerable: true, get() { getterCalls++; throw Error("getter invoked"); } });
    // An ordinary missing/inaccessible identifier is not a reflection failure.
    await reset(); await bfs([first, second, accessor]); await pair();
    assert.equal(getterCalls, 0);
    for (const collection of ["canonical", "visible"]) {
      for (const obscuredId of [extra.recordId, first.recordId]) {
        const record = new Proxy({ ...extra, recordId: obscuredId, projectId: projectB }, {
          getOwnPropertyDescriptor(target, key) {
            if (key === "recordId") { reflectionFailures++; throw Error("controlled identity reflection failure"); }
            return Reflect.getOwnPropertyDescriptor(target, key);
          },
        });
        const good = [first, second];
        const malformed = [...good, record];
        const patch = { records: collection === "canonical" ? malformed : good,
          visibleRows: collection === "visible" ? malformed : good };
        await reset(); await bfs(good); await pair();
        const commits = [];
        await render(patch, commits);
        assert(commits.length && commits.every(state => !state.table && state.choices.length === 0));
        cleared(); assert.equal(selects().length, 0);
        await bfs(good); cleared();
        await pair();
        await reset(); await bfs(patch.records, patch.visibleRows);
        assert.equal(selects().length, 0); cleared();
        await bfs(good); cleared();
      }
    }
    assert(reflectionFailures >= 4);
    assert.equal(getterCalls, 0);
    assert.deepEqual(effects, []);
    assert.equal(JSON.stringify(retained), initialRecords);
    assert.equal(JSON.stringify(syntheticState), originalState);
  });

  await run("R02 bounded strict UUID and digest preflight retains legitimate neighbors and duplicate rejection", async () => {
    const good = [first, second];
    const oversized = "a".repeat(100001);
    const invalidIds = [oversized, "a".repeat(36), "00000000-0000-4000-8000-00000000000A", 42, null];
    const invalidDigests = [oversized, "g".repeat(64), "A".repeat(64), "a".repeat(63), 42, null];
    for (const [key, probes] of [["recordId", invalidIds], ["projectId", invalidIds], ["sha256", invalidDigests]]) {
      for (const probe of probes) {
        const malformed = { ...connected, [key]: probe };
        for (const collection of ["canonical", "visible", "both"]) {
          const canonical = [...good, collection === "visible" ? connected : malformed];
          const visible = [...good, collection === "canonical" ? connected : malformed];
          await reset(); await bfs(canonical, visible);
          assert.deepEqual(options(), good.map(id));
          await pair();
        }
      }
    }
    for (const owner of [oversized, "a".repeat(36), "", null, 42]) {
      // Even matching malformed owner fields must not make a BFS pair eligible.
      const records = good.map(record => ({ ...record, projectId: owner }));
      await reset(); await bfs(records, records, { projectId: owner });
      assert.equal(selects().length, 0); cleared(); assertRadioStructure();
    }
    for (const collection of ["canonical", "visible"]) {
      const duplicate = { ...ccA, recordId: first.recordId, projectId: projectB, sha256: oversized };
      const malformed = [...good, duplicate];
      await reset();
      await bfs(collection === "canonical" ? malformed : good, collection === "visible" ? malformed : good);
      assert.equal(selects().length, 0); cleared();
    }
    await reset(); await bfs(good); await pair();
    assert.deepEqual(effects, []);
    assert.equal(JSON.stringify(retained), initialRecords);
    assert.equal(JSON.stringify(syntheticState), originalState);
  });

  await run("mounted parent filters, named controls, focus recovery and explicit action separation", async () => {
    await reset(); await panel(); assertRadioStructure(); await chooseFamily("bfs");
    await query("Breadth-First Search");
    await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    assert.match(inspection().textContent, /Breadth-First Search/);
    await pair(); await query(" breadth-FIRST search "); assert(table());
    const selected = selects()[0];
    search().getClientRects = () => [{}]; // Happy DOM lacks native layout.
    selected.focus();
    await panel({ records: [first, second, degreeA, degreeB] }); cleared();
    assert.equal(document.activeElement, selected);
    await pair();
    await panel({ status: "writing", records: [first, second, degreeA, degreeB] });
    cleared(); assertRadioStructure(); assert.equal(selected.isConnected, false); assert.equal(document.activeElement, search());
    await panel(); cleared(); await pair();
    await query("Degree Distribution"); cleared(); await query("Breadth"); cleared(); await pair();
    await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    const inspected = inspection().textContent;
    const clear = button("Clear comparison"); clear.focus(); await click(clear); cleared();
    assert.equal(document.activeElement, clear); assert.equal(family(), "bfs");
    assert.equal(inspection().textContent, inspected); assert.equal(search().value, "Breadth");
    await pair(); selects()[0].focus();
    const dialog = document.body.appendChild(document.createElement("dialog"));
    dialog.setAttribute("open", "");
    const confirmation = dialog.appendChild(document.createElement("button")); confirmation.focus();
    await panel({ status: "error" }); cleared(); assert.equal(document.activeElement, confirmation);
    dialog.remove();
    assert.deepEqual(effects, []); assert.equal(JSON.stringify(retained), initialRecords); assert.equal(JSON.stringify(syntheticState), originalState);
    // Positive controls use the unchanged explicit parent callbacks.
    await panel(); await click([...host.querySelectorAll(".analysis-history__list button")].at(-1));
    await click(button("Rerun on matching current input"));
    assert.deepEqual(effects.splice(0), ["rerun:" + first.recordId, "network"]);
    await click(button("Delete historical result\u2026"));
    assert.deepEqual(effects.splice(0), ["review:delete", "confirm", "commit:delete", "idb-access", "idb-open", "idb-write"]);
    await click(button("Clear project analysis history\u2026"));
    assert.deepEqual(effects.splice(0), ["review:clear", "confirm", "commit:clear", "idb-access", "idb-open", "idb-write"]);
  });

  console.log(JSON.stringify({ scope: "8G", result: "PASS", passed: cases.length, cases, admitted, upstreamRejected, controlled,
    evidence: "Producer and schema checks plus mounted StrictMode Happy DOM with controlled snapshot/action/IO doubles; native and exact-SHA qualification separate." }));
} finally {
  if (root) await act(async () => root.unmount());
  for (const restore of restores.reverse()) restore();
  await vite.close();
  await window.happyDOM.close();
}
