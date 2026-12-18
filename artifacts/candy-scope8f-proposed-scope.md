# Proposed Scope 8F contract for independent review

## Feature

Read-only comparison of exactly two distinct retained Connected Components results of the active project, alongside the existing Degree Distribution comparison. One family and one A/B pair at a time. Default family Degree Distribution, selected via labelled native radio controls placed before Result A/B. No family outside the two-entry allowlist. No automatic choice of family or pair. Always display both family choices while panel mounted, including unavailable states; selecting either is presentation-only. Preserve current Degree heading, status, two select controls, table labels, keyboard order A/B/Clear and 8E tests. Use heading/label specific to active family and uniquely named radio group. This is a proposed UX, not a frozen decision.

## Eligibility and lifecycle

Keep the four data-only inputs and current canonical and visible unique-ID maps. Same nonempty active owner, ready history, distinct record IDs and canonical tuple (recordId, sha256) in both sets, v1 completed CPU_ALGORITHM and CPU_OUTCOME, matching payload and record family. CPU backend only. Require validated parameters (CC null start/target); existing Degree fixture contracts unchanged. CC additionally checks safe integer count and size, positive size when count positive, zero count only empty arrays/map. Require coherent component IDs in the range [0,count), unique IDs, distinct vertices within the supplied record and exactly corresponding one-to-one map coverage. Do not cross-join two records or inspect actual graph. Defensive fail closed on malformed summaries even if old validator admits the shape. Reject from comparison only, leave records and import semantics intact. Digest of record must be syntactically valid and match visible tuple; rely on already validated canonical snapshot for cryptographic check (no new storage IO). The recorded-input digest fallback remains defensive Unavailable. Use canonical values, never trust visible row payload.

Selection state transient. Include active family in current comparison context along with owner, readiness and sorted eligible identities. Any changed eligible tuple, addition/removal even unselected, family change, owner change, non-ready status, reload/unmount clears both in same render. A/B/A family switch does not restore pair. Preserving equal eligible set across reordering, equivalent filters and irrelevant ineligible records stays unchanged. Project change/remount returns default Degree. Explicit Clear leaves family, filters, inspected result and storage alone. On last known ready stale snapshot, retain existing historical label and workspace warning. Cross-tab replacement rows/non-ready transition immediately invalidate. Do not poll or promise immediate revocation.

## CC presentation

- Direct count (including zero) and per-side first 12 recorded component sizes, order within each stored array, explicitly labelled omitted count. Do not align size list entries as corresponding components. No sizes when count zero.
- Show completion time, full local record UUID, Local or Imported / unverified, preview Yes/No, recorded graph type. Both graph types allowed because current CC implementation treats supplied membership snapshots identically, no temporal lineage claim. Use recorded graph type labels for clarity. No vertex total, largest/smallest or other aggregate beyond omitted count for presentation.
- Recorded input digest equality Match/Differ/Unavailable; description limited to recorded byte identity. Does not establish truth, topology, current graph, authorship or authority.
- Numeric values use exact saved decoded precision. No formatting that rounds or converts zero to unavailable. Render text only. No component color, vertex lists, component IDs, data-derived links or HTML.
- Accessible name for family choices and section, Result A/B and clear, polite atomic status inside region, semantic table headers. Maintain focus if control survives, recover to stable History search or family control if removed, preserve dialog focus. Test keyboard and actual 200% Chrome zoom with long labels, bounded list and narrow viewport.
- Retain existing inspector/filter/rerun/destructive controls separately.

## Proposed path allowlist (subject to freeze)

| Operation | Path | Purpose |
|---|---|---|
| MODIFY | src/components/AnalysisHistoryComparison.jsx | Closed family presentation and CC guard, transient context |
| MODIFY | src/components/AnalysisHistoryPanel.css | Radio layout/size wrapping as necessary |
| NEW | tests/candy-scope8f-history-comparison.test.mjs | CC + mixed family, strict lifecycle, security and regression |
| NEW | docs/CANDY_SCOPE8F_HISTORY_COMPARISON.md | User-facing snapshot semantics and limits |

Four paths maximum. Existing AnalysisHistoryPanel.jsx already supplies four inputs and focus tracking within .analysis-history__comparison-controls; place chooser and pair controls under stable focus wrapper. Only if actual implementation evidence requires panel focus changes should a fifth path be proposed prior to freeze. No change to existing test files. Avoid generic algorithm extensibility scaffolding; restrict to two families. All persistence, schema, coordinators, App.jsx, algorithms, workspace/model/native code, workflow, lockfiles and previous docs/evidence remain outside boundary. No dependency changes.

## Deferred

General differences, percentages, rankings, graph reconstruction, per-vertex comparison, component matching/lineage, CUDA STATIC/INCREMENTAL comparison, saved sessions, pinning, favorites, annotations, history migration, portability schema, research report export, benchmark management, model/Assistant architecture and dependency maintenance. BFS/DFS/Dijkstra/K-Core separate scopes. Vertex totals, largest/smallest and histograms require explicit approval even though deterministic aggregates are possible.

## Decisions requiring approval

1. Approve CC-only and four-path maximum extension with radio family chooser; default Degree. Approve exact allowlist at subsequent freeze.
2. Approve direct count + first 12 recorded sizes (independent lists, omission label), defer vertex total and extrema.
3. Approve CC-only partition consistency guard and ineligibility of inconsistent records without storage/schema change.
4. Approve mixed Hypergraph/DynamicHypergraph snapshots with distinct recorded-type labels, only descriptive semantics and no component matching.
5. Approve preserved stale-ready policy, no new immediate cross-tab revocation, and planned accessibility/focus behavior.

Readiness evidence only. Independent review precedes contract freeze.
