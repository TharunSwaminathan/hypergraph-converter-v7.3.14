import { useId, useState } from "react";

const isDigest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isNonnegativeNumber = value => Number.isFinite(value) && value >= 0;

const DEGREE = "degree_distribution";
const COMPONENTS = "connected_components";
const BFS = "bfs";
const familyNames = { [DEGREE]: "Degree Distribution", [COMPONENTS]: "Connected Components", [BFS]: "Breadth-First Search" };
const isInteger = value => Number.isSafeInteger(value) && value >= 0;
const isId = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const isTimestamp = value => typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const isText = (value, limit = 160) => typeof value === "string" && value.length <= limit
  && ![...value].some(character => character.codePointAt(0) < 32 || character.codePointAt(0) === 127);
const exact = (value, names) => value && Object.keys(value).length === names.length && names.every(key => Object.hasOwn(value, key));

// Strict BFS identity preflight bounds strings before regex, map or equality work.
const isStrictId = value => typeof value === "string" && value.length === 36 && isId(value);
const isStrictDigest = value => typeof value === "string" && value.length === 64 && isDigest(value);

function ownData(value, key, strict = false) {
  if (value == null || typeof value !== "object") return undefined;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    return descriptor && Object.hasOwn(descriptor, "value") ? descriptor.value : undefined;
  } catch (error) {
    if (strict) throw error;
    return undefined;
  }
}

const encoder = new TextEncoder();
// Match the retained-record validation bounds, not the tighter capture limits.
// Inspect descriptors before any nested property is read. Count JSON bytes on
// primitives and keys, without serializing an object or invoking toJSON.
function boundedHistoryRecord(record, copyData = false) {
  const active = new Set();
  const invalid = Symbol("invalid retained data");
  let nodes = 0, bytes = 0;
  const input = ownData(record, "input");
  const add = amount => {
    bytes += amount;
    return bytes <= 256 * 1024;
  };
  const primitiveBytes = value => encoder.encode(JSON.stringify(value)).byteLength;
  function visit(value, depth) {
    if (++nodes > 30000 || depth > 20) return invalid;
    if (value === null || typeof value === "boolean") return add(primitiveBytes(value)) ? value : invalid;
    if (typeof value === "number") return Number.isFinite(value) && add(primitiveBytes(value)) ? value : invalid;
    if (typeof value === "string") return value.length <= 60000 && add(primitiveBytes(value)) ? value : invalid;
    if (!value || typeof value !== "object" || active.has(value)) return invalid;
    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return invalid;
    const length = array ? (copyData ? ownData(value, "length") : value.length) : 0;
    if (array && (copyData && !isInteger(length) || length > 10000)) return invalid;
    const keys = Reflect.ownKeys(value);
    if (array && keys.length !== length + 1) return invalid;
    // BFS renders a descriptor-validated plain snapshot, so later reads do
    // not access the caller's object. CC retains its qualified record path.
    const result = copyData ? (array ? [] : Object.create(null)) : value;
    active.add(value);
    let first = true;
    if (!add(2)) return invalid;
    for (const key of keys) {
      if (array && key === "length") continue;
      if (typeof key !== "string" || key.length > 240 || ["__proto__", "prototype", "constructor"].includes(key)) return invalid;
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= length)) return invalid;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) return invalid;
      // A missing/undefined input digest is deliberately an Unavailable state.
      if (value === input && key === "contentSha256" && descriptor.value === undefined) continue;
      if (!first && !add(1)) return invalid;
      first = false;
      if (!array && !add(primitiveBytes(key) + 1)) return invalid;
      const child = visit(descriptor.value, depth + 1);
      if (child === invalid) return invalid;
      if (copyData) result[key] = child;
    }
    active.delete(value);
    return result;
  }
  const result = visit(record, 0);
  return result === invalid ? null : { bytes, nodes, record: result };
}

function coherentComponents(data) {
  if (!exact(data, ["algorithm", "components", "vertexToComponent", "count"])
    || !isInteger(data.count) || !Array.isArray(data.components) || data.components.length !== data.count
    || !exact(data.vertexToComponent, ["mapEntries"]) || !Array.isArray(data.vertexToComponent.mapEntries)) return false;
  const ids = new Set(), members = new Map();
  for (const component of data.components) {
    if (!exact(component, ["id", "vertices", "size", "color"])
      || !isInteger(component.id) || component.id >= data.count || ids.has(component.id)
      || !isInteger(component.size) || component.size === 0 || !Array.isArray(component.vertices)
      || component.vertices.length !== component.size || !isText(component.color, 40)) return false;
    ids.add(component.id);
    for (const vertex of component.vertices) {
      if (typeof vertex !== "string" || members.has(vertex)) return false;
      members.set(vertex, component.id);
    }
  }
  const mapping = data.vertexToComponent.mapEntries;
  if (mapping.length !== members.size) return false;
  const mapped = new Set();
  for (const pair of mapping) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string"
      || !isInteger(pair[1]) || pair[1] >= data.count || mapped.has(pair[0])
      || !members.has(pair[0]) || members.get(pair[0]) !== pair[1]) return false;
    mapped.add(pair[0]);
  }
  return mapped.size === members.size;
}

function coherentBfs(data, start) {
  if (!exact(data, ["algorithm", "startVertex", "visitOrder", "edgesUsed", "distances", "reached", "total"])
    || data.startVertex !== start || !Array.isArray(data.visitOrder)
    || !isInteger(data.reached) || data.reached === 0 || data.reached !== data.visitOrder.length
    || !isInteger(data.total) || data.total < data.reached || data.visitOrder[0] !== start
    || !exact(data.distances, ["mapEntries"]) || !Array.isArray(data.distances.mapEntries)
    || data.distances.mapEntries.length !== data.reached
    || !Array.isArray(data.edgesUsed) || data.edgesUsed.length !== data.reached - 1) return false;

  const visitIndices = new Map();
  for (const [index, vertex] of data.visitOrder.entries()) {
    if (typeof vertex !== "string" || !vertex.trim() || visitIndices.has(vertex)) return false;
    visitIndices.set(vertex, index);
  }

  const distances = new Map();
  for (const pair of data.distances.mapEntries) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string"
      || !visitIndices.has(pair[0]) || distances.has(pair[0])
      || !isInteger(pair[1]) || pair[1] >= data.reached) return false;
    distances.set(pair[0], pair[1]);
  }
  let previousDistance = 0;
  for (const [index, vertex] of data.visitOrder.entries()) {
    const distance = distances.get(vertex);
    if (!distances.has(vertex) || (index === 0 ? distance !== 0 : distance === 0)
      || distance < previousDistance) return false;
    previousDistance = distance;
  }

  const parents = new Map();
  for (const edge of data.edgesUsed) {
    if (!exact(edge, ["from", "to"]) || typeof edge.from !== "string" || typeof edge.to !== "string"
      || !visitIndices.has(edge.from) || !visitIndices.has(edge.to) || edge.from === edge.to
      || edge.to === start || parents.has(edge.to)
      || visitIndices.get(edge.from) >= visitIndices.get(edge.to)
      || distances.get(edge.to) !== distances.get(edge.from) + 1) return false;
    parents.set(edge.to, visitIndices.get(edge.from));
  }
  // FIFO discovery children are visited in the order of their parents'
  // processing. Check parent indices in visit order, not edge serialization order.
  let previousParent = -1;
  for (let index = 1; index < data.visitOrder.length; index++) {
    const parent = parents.get(data.visitOrder[index]);
    if (parent === undefined || parent < previousParent) return false;
    previousParent = parent;
  }
  return true;
}

function validCpuMetadata(record, owner, family) {
  if (!exact(record, ["schemaVersion", "recordId", "projectId", "projectRevisionAtCapture", "createdAt", "completedAt",
    "analysisType", "algorithm", "label", "parameters", "input", "execution", "status", "payload", "resultSha256",
    "provenance", "completionSha256", "sha256"])) return false;
  const { input, execution, provenance, parameters, payload } = record;
  const inputKeys = ["graphId", "graphVersion", "graphType", "graphFingerprint", "workspacePublicationRevision", "sourceDigest", "preview"];
  if (input && Object.hasOwn(input, "contentSha256")) inputKeys.push("contentSha256");
  return record.projectId === owner && isId(owner) && isId(record.recordId) && isDigest(record.sha256)
    && record.schemaVersion === 1 && record.status === "completed"
    && record.analysisType === "CPU_ALGORITHM" && record.algorithm === family && record.label === familyNames[family]
    && (record.projectRevisionAtCapture === null || isInteger(record.projectRevisionAtCapture) && record.projectRevisionAtCapture > 0)
    && isTimestamp(record.createdAt) && isTimestamp(record.completedAt) && Date.parse(record.completedAt) >= Date.parse(record.createdAt)
    && isDigest(record.resultSha256) && isDigest(record.completionSha256)
    && exact(parameters, ["startVertex", "targetVertex"]) && parameters.targetVertex === null
    && (family === COMPONENTS ? parameters.startVertex === null
      : isText(parameters.startVertex, 512) && Boolean(parameters.startVertex.trim()))
    && exact(input, inputKeys) && isText(input.graphId) && isInteger(input.graphVersion) && isText(input.graphFingerprint)
    && ["Hypergraph", "DynamicHypergraph"].includes(input.graphType) && typeof input.preview === "boolean"
    && (input.workspacePublicationRevision === null || isInteger(input.workspacePublicationRevision))
    && (input.sourceDigest === null || isDigest(input.sourceDigest))
    && exact(execution, ["backend", "runtimeVersion", "deviceName", "compilerVersion"]) && execution.backend === "CPU"
    && execution.runtimeVersion === null && execution.deviceName === null && execution.compilerVersion === null
    && exact(provenance, ["origin", "sourceProjectId", "sourceRecordId", "sourceRecordSha256", "sourceProjectRevision", "nativeRequestDigest"])
    && (provenance.origin === "LOCAL"
      ? [provenance.sourceProjectId, provenance.sourceRecordId, provenance.sourceRecordSha256, provenance.sourceProjectRevision].every(value => value === null)
      : provenance.origin === "IMPORTED" && isId(provenance.sourceProjectId) && isId(provenance.sourceRecordId)
        && isDigest(provenance.sourceRecordSha256) && (provenance.sourceProjectRevision === null || isInteger(provenance.sourceProjectRevision)))
    && (provenance.nativeRequestDigest === null || isDigest(provenance.nativeRequestDigest))
    && exact(payload, ["schemaVersion", "kind", "data"]) && payload.schemaVersion === 1
    && payload.kind === "CPU_OUTCOME" && payload.data?.algorithm === family;
}

function isComponentResult(record, owner) {
  try {
    const budget = boundedHistoryRecord(record);
    return budget && validCpuMetadata(record, owner, COMPONENTS) && coherentComponents(record.payload.data) ? budget : null;
  } catch {
    // Malformed controlled data (including failed reflection) is ineligible.
    return null;
  }
}

function isBfsResult(record, owner) {
  try {
    const budget = boundedHistoryRecord(record, true);
    const snapshot = budget?.record;
    return budget && isStrictId(snapshot.projectId) && isStrictId(snapshot.recordId) && isStrictDigest(snapshot.sha256)
      && validCpuMetadata(snapshot, owner, BFS)
      && coherentBfs(snapshot.payload.data, snapshot.parameters.startVertex) ? budget : null;
  } catch {
    // Controlled malformed data and failed reflection remain ineligible.
    return null;
  }
}

function uniqueRecordsById(records, bounded, strict = false) {
  const byId = new Map();
  const length = strict ? ownData(records, "length", true) : records.length;
  if (bounded && (Object.getPrototypeOf(records) !== Array.prototype || strict && !isInteger(length)
    || length > 24 || Reflect.ownKeys(records).length !== length + 1)) return byId;
  for (let index = 0; index < length; index++) {
    const descriptor = bounded ? Object.getOwnPropertyDescriptor(records, index) : null;
    if (bounded && (!Object.hasOwn(descriptor ?? {}, "value") || strict && !descriptor.enumerable)) return new Map();
    const record = strict ? descriptor.value : ownData(records, index);
    // Enumerate identity before inspecting family, owner or digest. An
    // otherwise-ineligible record can still make a valid ID ambiguous.
    const id = ownData(record, "recordId", strict);
    if (strict ? !isStrictId(id) : typeof id !== "string" || !id.trim()) continue;
    byId.set(id, byId.has(id) ? null : record);
  }
  return byId;
}

function isDegreeResult(record, projectId) {
  const { payload } = record;
  const summary = payload?.data;
  return record.projectId === projectId && isDigest(record.sha256)
    && record.schemaVersion === 1 && record.status === "completed"
    && record.analysisType === "CPU_ALGORITHM" && record.execution?.backend === "CPU"
    && record.algorithm === "degree_distribution"
    && payload?.schemaVersion === 1 && payload.kind === "CPU_OUTCOME"
    && summary?.algorithm === "degree_distribution"
    && Number.isSafeInteger(summary.totalVertices) && summary.totalVertices >= 0
    && [summary.min, summary.max, summary.avg].every(isNonnegativeNumber)
    && typeof record.completedAt === "string" && typeof record.input?.preview === "boolean"
    && (record.provenance?.origin === "LOCAL" || record.provenance?.origin === "IMPORTED");
}

function eligibleRecords(projectId, status, records, visibleRows, family) {
  const eligible = new Map();
  const strict = family === BFS;
  if (status !== "ready" || (strict ? !isStrictId(projectId) : !projectId.trim())) return eligible;

  const bounded = family === COMPONENTS || strict;
  try {
    if (!Array.isArray(records) || !Array.isArray(visibleRows)) return eligible;
    const canonical = uniqueRecordsById(records, bounded, strict);
    let bytes = 0, nodes = 0;
    for (const [id, visible] of uniqueRecordsById(visibleRows, bounded, strict)) {
      const record = canonical.get(id);
      const visibleDigest = ownData(visible, "sha256", strict);
      if (strict) {
        if (!record) continue;
        const visibleOwner = ownData(visible, "projectId", true);
        const canonicalOwner = ownData(record, "projectId", true);
        const canonicalDigest = ownData(record, "sha256", true);
        if (!isStrictId(visibleOwner) || !isStrictId(canonicalOwner)
          || !isStrictDigest(visibleDigest) || !isStrictDigest(canonicalDigest)
          || visibleOwner !== projectId || canonicalOwner !== projectId
          || visibleDigest !== canonicalDigest || ownData(record, "algorithm", true) !== family) continue;
      } else if (!record || ownData(visible, "projectId") !== projectId || visibleDigest !== ownData(record, "sha256")
        || ownData(record, "algorithm") !== family) continue;
      let admitted = record;
      if (bounded) {
        const budget = strict ? isBfsResult(record, projectId) : isComponentResult(record, projectId);
        if (!budget) continue;
        admitted = budget.record;
        if (strict && (!isStrictId(admitted.recordId) || !isStrictDigest(admitted.sha256)
          || admitted.recordId !== id || admitted.sha256 !== visibleDigest)) continue;
        bytes += budget.bytes;
        nodes += budget.nodes;
        // The supplied eligible subset cannot legitimately exceed the existing envelope bounds.
        if (bytes > 2 * 1024 * 1024 || nodes > 50000) return new Map();
      } else if (!isDegreeResult(record, projectId)) continue;
      eligible.set(JSON.stringify([id, admitted.sha256]), admitted);
    }
    return eligible;
  } catch {
    return new Map();
  }
}

const summaryRows = [
  ["Vertex count", record => record.payload.data.totalVertices],
  ["Minimum incidence degree", record => record.payload.data.min],
  ["Maximum incidence degree", record => record.payload.data.max],
  ["Mean incidence degree", record => record.payload.data.avg],
  ["Completed", record => record.completedAt],
  ["Record ID", record => record.recordId],
  ["Origin", record => record.provenance.origin === "IMPORTED" ? "Imported / unverified" : "Local"],
  ["Preview input", record => record.input.preview ? "Yes" : "No"],
];

function ComponentSizes({ record, side }) {
  const components = record.payload.data.components;
  if (!components.length) return "No recorded components.";
  return <>
    <ul className="analysis-history__component-sizes" aria-label={"Recorded sizes for Result " + side}>
      {components.slice(0, 12).map((component, index) => <li key={index}>{component.size}</li>)}
    </ul>
    {components.length > 12 && <p>{components.length - 12} more recorded components omitted.</p>}
  </>;
}

const componentRows = [
  ["Component count", record => record.payload.data.count],
  ["Recorded component sizes", (record, side) => <ComponentSizes record={record} side={side} />],
  ...summaryRows.slice(4),
  ["Recorded graph type", record => record.input.graphType],
];

const escapedIdentifierCharacter = /[\p{White_Space}\p{Cc}\p{Bidi_Control}\p{Default_Ignorable_Code_Point}\uD800-\uDFFF]/u;
const abbreviation = " [abbreviated]";
const labelLimit = 160;

function identifierToken(character) {
  if (character === "\\") return "\\\\";
  if (character === '"') return '\\"';
  if (character === "'") return "\\'";
  if (!escapedIdentifierCharacter.test(character)) return character;
  const codePoint = character.codePointAt(0);
  const hex = codePoint.toString(16).toUpperCase();
  return codePoint <= 0xffff ? "\\u" + hex.padStart(4, "0") : "\\u{" + hex.padStart(6, "0") + "}";
}

function displayedIdentifier(value, visitLabel) {
  const tokens = [];
  const prefixLimit = labelLimit - 2 - abbreviation.length;
  let length = 0, prefixEnd = 0;
  for (const character of value) {
    const token = identifierToken(character);
    const points = [...token].length;
    if (visitLabel && length + points > labelLimit - 2) {
      return '"' + tokens.slice(0, prefixEnd).join("") + '"' + abbreviation;
    }
    length += points;
    tokens.push(token);
    if (length <= prefixLimit) prefixEnd = tokens.length;
  }
  return '"' + tokens.join("") + '"';
}

function Identifier({ value, visitLabel = false }) {
  return <bdi dir="ltr" className="analysis-history__identifier">{displayedIdentifier(value, visitLabel)}</bdi>;
}

function BfsVisits({ record, side }) {
  const data = record.payload.data;
  const distances = new Map(data.distances.mapEntries);
  return <>
    <ol className="analysis-history__visit-order" aria-label={"Recorded visits for Result " + side}>
      {data.visitOrder.slice(0, 12).map((vertex, index) => <li key={index}>
        <Identifier value={vertex} visitLabel /> <span>Distance: {distances.get(vertex)}</span>
      </li>)}
    </ol>
    {data.visitOrder.length > 12 && <p>{data.visitOrder.length - 12} more recorded visits omitted.</p>}
  </>;
}

const bfsRows = [
  ["Recorded start vertex", record => <Identifier value={record.payload.data.startVertex} />],
  ["Reached membership vertex count", record => record.payload.data.reached],
  ["Total membership vertex count", record => record.payload.data.total],
  ["Recorded visit order and distance", (record, side) => <BfsVisits record={record} side={side} />],
  ...summaryRows.slice(4),
  ["Recorded graph type", record => record.input.graphType],
];

function ComparisonResult({ first, second, family }) {
  const firstDigest = first.input.contentSha256;
  const secondDigest = second.input.contentSha256;
  let digestStatus = "Unavailable";
  if (isDigest(firstDigest) && isDigest(secondDigest)) {
    digestStatus = firstDigest === secondDigest ? "Match" : "Differ";
  }
  const rows = family === DEGREE ? summaryRows : family === COMPONENTS ? componentRows : bfsRows;
  return <>
    {family === COMPONENTS && <p>Each size list describes its own recorded snapshot in saved order. List positions do not identify corresponding components.</p>}
    {family === BFS && <p>Each visit list describes its own recorded snapshot in saved order. Distances are recorded unit co-membership hops from that result's recorded start vertex. List positions and labels do not identify corresponding vertices. Identifier quotes and escapes are display notation. Abbreviated visit labels can be inspected in the complete historical result.</p>}
    <table aria-label={"Recorded " + familyNames[family] + " comparison"}>
      <thead><tr>
        <th scope="col">Recorded field</th><th scope="col">Result A</th><th scope="col">Result B</th>
      </tr></thead>
      <tbody>{rows.map(([label, display]) => <tr key={label}>
        <th scope="row">{label}</th><td>{display(first, "A")}</td><td>{display(second, "B")}</td>
      </tr>)}</tbody>
    </table>
    <p>Recorded input digests <strong>{digestStatus}</strong>.</p>
    <p>A match describes recorded input identity only. It does not authenticate authorship or execution,
      establish current graph equivalence, or authorize rerun, Apply, storage changes or execution.</p>
  </>;
}

export default function AnalysisHistoryComparison({ projectId, status, records, visibleRows }) {
  const headingId = useId();
  const familyName = useId();
  const owner = typeof projectId === "string" ? projectId : "";
  const [selection, setSelection] = useState({ owner, family: DEGREE, context: "", first: "", second: "", notice: "" });
  const family = selection.owner === owner ? selection.family : DEGREE;
  const eligible = eligibleRecords(owner, status, records, visibleRows, family);
  const contextOwner = family === BFS && !isStrictId(owner) ? "" : owner;
  const context = JSON.stringify([contextOwner, family, status === "ready", [...eligible.keys()].sort()]);
  let current = selection;
  // Reset before commit so a later snapshot cannot revive an invalidated pair.
  if (selection.context !== context) {
    current = {
      owner, family, context, first: "", second: "",
      notice: selection.first || selection.second ? "Comparison choices cleared because available results changed."
        : selection.context === "" ? selection.notice : "",
    };
    setSelection(current);
  }

  const unavailable = status !== "ready" ? "Comparison is unavailable while project history is not ready."
    : eligible.size < 2 ? "Comparison needs two retained " + familyNames[family] + " results that match the current filters." : "";
  const announcement = [current.notice, unavailable].filter(Boolean).join(" ");
  const first = eligible.get(current.first);
  const second = eligible.get(current.second);

  function chooseFamily(value) {
    if (value !== DEGREE && value !== COMPONENTS && value !== BFS) return;
    setSelection(previous => previous.family === value ? previous : {
      ...previous, family: value, context: "", first: "", second: "",
      notice: previous.first || previous.second ? "Comparison choices cleared because available results changed." : "",
    });
  }

  function choose(slot, other, value) {
    setSelection({ ...current, [slot]: eligible.has(value) && value !== current[other] ? value : "", notice: "" });
  }

  return <section className="analysis-history__comparison" aria-labelledby={headingId}>
    <h4 id={headingId}>Compare {familyNames[family]} results</h4>
    {family === DEGREE && <p>Read-only historical snapshot data. Degree counts the hyperedges containing a vertex.</p>}
    {family === COMPONENTS && <p>Read-only historical snapshot data. Connected Components records the components of the hyperedge-membership snapshot.</p>}
    {family === BFS && <p>Read-only historical snapshot data. Breadth-First Search records unweighted traversal of vertex co-membership from each recorded start vertex.</p>}
    <p role="status" aria-atomic="true" className="analysis-history__count">{announcement}</p>
    <div className="analysis-history__comparison-controls">
      <fieldset className="analysis-history__comparison-family">
        <legend>Comparison algorithm</legend>
        {[DEGREE, COMPONENTS, BFS].map(value => <label key={value}>
          <input type="radio" name={familyName} value={value} checked={family === value}
            onChange={event => chooseFamily(event.currentTarget.value)} />
          {familyNames[value]}
        </label>)}
      </fieldset>
      {!unavailable && <>
        {[
          ["Result A", "first", "second"],
          ["Result B", "second", "first"],
        ].map(([label, slot, other]) => <label key={slot}>{label}
          <select value={current[slot]} onChange={event => choose(slot, other, event.currentTarget.value)}>
            <option value="">Choose a result</option>
            {[...eligible].map(([identity, record]) => <option key={identity} value={identity} disabled={identity === current[other]}>
              {record.completedAt} · {record.recordId}
            </option>)}
          </select>
        </label>)}
        <button className="hg-btn" type="button"
          onClick={() => setSelection({ ...current, first: "", second: "", notice: current.first || current.second ? "Comparison cleared." : current.notice })}>
          Clear comparison
        </button>
      </>}
    </div>
    {first && second && first.recordId !== second.recordId && <ComparisonResult first={first} second={second} family={family} />}
  </section>;
}
