import { useId, useState } from "react";

const isDigest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const isNonnegativeNumber = value => Number.isFinite(value) && value >= 0;

function uniqueRecordsById(records) {
  const byId = new Map();
  for (const record of records) {
    const id = record?.recordId;
    if (typeof id !== "string" || !id.trim()) continue;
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

function eligibleRecords(projectId, status, records, visibleRows) {
  const eligible = new Map();
  if (status !== "ready" || !projectId.trim() || !Array.isArray(records) || !Array.isArray(visibleRows)) return eligible;

  const canonical = uniqueRecordsById(records);
  for (const [id, visible] of uniqueRecordsById(visibleRows)) {
    const record = canonical.get(id);
    if (!record || visible?.projectId !== projectId || visible.sha256 !== record.sha256 || !isDegreeResult(record, projectId)) continue;
    eligible.set(JSON.stringify([id, record.sha256]), record);
  }
  return eligible;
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

function ComparisonResult({ first, second }) {
  const firstDigest = first.input.contentSha256;
  const secondDigest = second.input.contentSha256;
  let digestStatus = "Unavailable";
  if (isDigest(firstDigest) && isDigest(secondDigest)) {
    digestStatus = firstDigest === secondDigest ? "Match" : "Differ";
  }
  return <>
    <table aria-label="Recorded Degree Distribution comparison">
      <thead><tr>
        <th scope="col">Recorded field</th><th scope="col">Result A</th><th scope="col">Result B</th>
      </tr></thead>
      <tbody>{summaryRows.map(([label, display]) => <tr key={label}>
        <th scope="row">{label}</th><td>{display(first)}</td><td>{display(second)}</td>
      </tr>)}</tbody>
    </table>
    <p>Recorded input digests <strong>{digestStatus}</strong>.</p>
    <p>A match describes recorded input identity only. It does not authenticate authorship or execution,
      establish current graph equivalence, or authorize rerun, Apply, storage changes or execution.</p>
  </>;
}

export default function AnalysisHistoryComparison({ projectId, status, records, visibleRows }) {
  const headingId = useId();
  const owner = typeof projectId === "string" ? projectId : "";
  const eligible = eligibleRecords(owner, status, records, visibleRows);
  const context = JSON.stringify([owner, status === "ready", [...eligible.keys()].sort()]);
  const [selection, setSelection] = useState({ context, first: "", second: "", notice: "" });
  let current = selection;
  // Reset before commit so a later snapshot cannot revive an invalidated pair.
  if (selection.context !== context) {
    current = {
      context, first: "", second: "",
      notice: selection.first || selection.second ? "Comparison choices cleared because available results changed." : "",
    };
    setSelection(current);
  }

  const unavailable = status !== "ready" ? "Comparison is unavailable while project history is not ready."
    : eligible.size < 2 ? "Comparison needs two retained Degree Distribution results that match the current filters." : "";
  const announcement = [current.notice, unavailable].filter(Boolean).join(" ");
  const first = eligible.get(current.first);
  const second = eligible.get(current.second);

  function choose(slot, other, value) {
    setSelection({ ...current, [slot]: eligible.has(value) && value !== current[other] ? value : "", notice: "" });
  }

  return <section className="analysis-history__comparison" aria-labelledby={headingId}>
    <h4 id={headingId}>Compare Degree Distribution results</h4>
    <p>Read-only historical snapshot data. Degree counts the hyperedges containing a vertex.</p>
    <p role="status" aria-atomic="true" className="analysis-history__count">{announcement}</p>
    {!unavailable && <div className="analysis-history__comparison-controls">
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
        onClick={() => setSelection({ context, first: "", second: "", notice: current.first || current.second ? "Comparison cleared." : current.notice })}>
        Clear comparison
      </button>
    </div>}
    {first && second && first.recordId !== second.recordId && <ComparisonResult first={first} second={second} />}
  </section>;
}
