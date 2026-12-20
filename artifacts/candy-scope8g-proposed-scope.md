# Scope 8G proposed implementation scope

**Status: Phase A recommendation awaiting independent review and contract freeze.** Baseline 46fc6fa058488120556de580e9c52311f89466a6, exact tree 31608528f0ecd3fc481e6b044948b8d58368a4d2.

## Objective

Add a third read-only retained comparison family, Breadth-First Search (bfs), within the same active project and search/backend/origin filters. Degree Distribution remains default, Connected Components remains supported, and no other new family is eligible. Exactly one family and two distinct eligible retained records are compared. The feature works in a history-only project independently of a loaded current graph.

## Recommended scientific presentation

Allow either equal or differing recorded start vertices. Each result describes a historical traversal from its own origin and its own recorded input. Requiring equal root labels would hide useful observations and does not prove vertex identity. Show each recorded root explicitly. Peer labels and order positions do not establish component, path or vertex correspondence. BFS uses CPU unweighted co-membership traversal under the recorded Hypergraph/DynamicHypergraph membership snapshot. Distances are recorded hops from each result's own root, not weighted or temporal path costs.

Recommended displayed fields (subject to freeze):

- Recorded start vertex (exact content, safe textual representation).
- Recorded reached count and recorded total membership vertices (integers shown exactly).
- Independent first 12 visit entries in original saved order, each with its own recorded step distance. No aligned per-vertex row relation or reorder. Side-labelled lists and explicit number of omitted recorded visits; at 12 no omission, above 12 show number. Preserve valid zero distance.
- Completed timestamp, full local record ID, Local or Imported / unverified origin, preview Yes/No and explicit recorded graph type. Recorded input digests Match/Differ/Unavailable and existing explanatory warning. The local ID/SHA selection is full identity, not a prefix.
- No predecessor display or recorded graph drawing; edgesUsed checked for consistency. No numeric differences, unreachable ratio or derived counts, histograms/max distance, ranking, graph equivalence or per-vertex joins.

Text safety recommendation: literal text only, no HTML/data-driven style or links. Use bidirectional isolation and a clear representation of control/whitespace that could misleadingly obscure the exact label. Full start and full record UUID remain visible, safe bounded wrap. For list labels that may be as long as 60,000 code units under storage bounds, propose a maximum 160 displayed Unicode code points and explicitly mark any abbreviation, with the full stored record accessible through ordinary inspector. Never use abbreviated labels as identity. The precise visible-escape policy and display cap are freeze decisions. Lists and labels must remain readable/operable at native narrow viewport and actual 200% zoom.

## Proposed comparison-only guard

Require ready state, owner, exact visible/canonical UUID+SHA identity, duplicate-ID ambiguity across supplied collections, completed schema-v1 CPU BFS kind/label/metadata, origin and record/input fields consistent with existing retained history. The payload keys are algorithm, startVertex, visitOrder, edgesUsed, distances, reached and total. Validate bounded plain data before deeper reads. Only BFS uses the new invariant checks. Retain existing exact Degree predicate and CC guard/selection behavior.

1. Exact nonblank canonical start string, same as recorded parameters.startVertex. Existing start parameter text bound 512, target null. Root is first in a positive visit list.
2. Dense visit array, unique nonblank string labels in saved order. No coercion, sparse arrays, accessors or exotic structures.
3. Safe integer reached equals visit count, 1<=reached<=total with total safe. Do not cap total to visited array size. Positive-root eligibility recommended because the pure empty traversal means absent root and normal UI cannot run from an unavailable start. Preserve any empty/ambiguous stored record in existing inspector, without comparison table.
4. Exact supported mapEntries representation, dense pairs, unique string keys matching the visited set exactly. Finite safe integer distances 0..reached-1, root only zero, other values positive, nondecreasing sequence in visitOrder.
5. edgesUsed is dense array of exact from/to pairs, length reached-1. Both endpoints visited, no self edge or edge into root, each non-root has one parent, parent earlier in order and distance(parent)+1=distance(child). Do not require a particular map or edge-pair order beyond these relationships. No graph topology or execution proof.
6. Existing retained-record budget 256 KiB, depth 20, nodes 30,000, array 10,000, string 60,000. Existing eligible collection bounds 24 rows, 2 MiB and 50,000 nodes. Reuse or extend the CC descriptor-first guard only if CC semantics are preserved. Linear per-record Maps/Sets, no cross-snapshot joins or active graph reads. Reject controlled sparse/oversize/cyclic/accessor/exotic and unsafe keys, with error boundary behavior already used for invalid rows. No new record limits or use of tighter capture limits.

A singleton with root distance zero/no edges is valid. Disconnected subset is valid and cannot name absent vertices from retained data. Correctly resealed invalid historical records may pass generic shape checks. They must remain intact and inspectable without becoming eligible for BFS comparison. The guard demonstrates only internal consistency, not actual connectivity, shortest-path authenticity or authorship.

## Lifecycle and authority

Preserve owner-key remount, native family radio chooser (three choices, default Degree), named comparison region with nonignored status, A then B then Clear, exactly two distinct canonical tuples. Context contains owner, selected family, ready status and sorted active eligible tuples. Clear pair before render commit on family/owner/non-ready or changed tuple set, including add/remove, same ID changed SHA and ambiguous duplicate. Equivalent filters/reorder and unrelated or ineligible result changes retain a valid pair unless active eligibility changes. A/B/A and switching families cannot restore prior selections. Clear affects only ephemeral pair. No persistent selection or cached family-specific state.

Existing stale last-ready snapshot may remain visible with stale owner warning until reload or actual snapshot change. No promise of immediate cross-tab revocation or polling. Existing mutation guards remain. Preserve explicit inspection, rerun (matching current input and recorded valid root), delete/clear scoped review, confirmation and dialog focus. Comparison never reads/writes storage, retrieves active graph, executes algorithms/Runtime/CUDA, calls network/bridge/model, invokes Assistant, grants action authority, or changes graph/workspace/source/memory/preferences. No action props added.

## Proposed boundary

| Operation | Path |
|---|---|
| Modify | src/components/AnalysisHistoryComparison.jsx |
| Modify | src/components/AnalysisHistoryPanel.css |
| Add | tests/candy-scope8g-history-comparison.test.mjs |
| Add | docs/CANDY_SCOPE8G_HISTORY_COMPARISON.md |

The 1,453-entry candidate tree contains both modify paths and lacks both add paths. Removing only the two authorized proposed modifications leaves the 1,451-entry protected subset, recorded with exact modes and Git blobs in candy-scope8g-protected-history.json. No other path is currently needed. Separate authorization if a fifth path becomes necessary. Leave parent AnalysisHistoryPanel.jsx, original Scope 8E/8F test files, algorithms, src/App.jsx, storage/persistence/coordinators, schema, import/export, platform/workflow, Assistant/Ollama, Runtime/CUDA, dependencies and workflows unchanged.

## Explicit deferred and excluded items

DFS, shortest path, K-core and motif comparison, per-vertex correspondence, predecessor display, derived counts or metrics, numeric differences, ranking, persistence/export of comparisons, live computation, graph reconstruction, schema migration, general UI redesign, native/Runtime or CUDA changes, Assistant/model orchestration, dependency maintenance are outside Scope 8G.

## Decisions for independent review and contract freeze

1. Adopt different-start descriptive policy and exact field list.
2. Approve positive-root BFS eligibility with empty/absent-root cases retained for ordinary inspection.
3. Approve consistency guard requirements, including exact key set, level ordering and discovery tree relation.
4. Approve first-12 independent visit entries, side-relative recorded distances and safe label presentation/explicit abbreviation policy.
5. Approve four-path boundary and proposed Q01–Q14 plan.

No feature implementation, contract freeze, staging, commit, publication, tag or qualification executed.
