# Scope 8E readiness review

Readiness branch `candy-integration-scope8e-readiness`, qualified Scope 8D baseline `6d8e73db142eec249aa9a1cbabc70ffb11be30d0`, tree `6758fb88dbdc63dd378a337011e5d8b84c1cd3d2`. Local and live remote `main` and the peeled `candy-integration-scope8d-history-search-qualified` tag matched the baseline. The readiness branch was already present locally and had no corresponding remote ref at inspection.

## Recommended scope for review

**Compare two retained Degree Distribution results within the active project.** Scope 8D already finds retained results by label, backend and origin. The panel currently inspects one record at a time. Comparing two summaries is an incremental next step that uses the existing validated records and leaves retention, portability, computation and model behavior alone. This recommendation addresses the result comparison deferred in Scope 8C and in the Scope 8D readiness register (F-03). It is a proposed feature rather than a finding against Scope 8D.

| Alternative | Assessment |
|---|---|
| Degree Distribution summary comparison | Uses four existing scalar fields with one clear meaning. The interaction can remain inside the project-keyed history view and works on history-only projects after Resume. |
| General comparison across analysis families | Different shapes and semantics require independent definitions. A motif delta and an absolute count, for example, have different meanings. Leave these families for separate review. |
| Notes, custom labels, favorites or pinning | These would require storage ownership, lifecycle and transfer rules. The stored label is tied to the algorithm schema, and pins would interact with eviction and the completion ledger. Defer. |
| Retention and replay-ledger changes | Require separate storage and failure contracts. The current limits and the Scope 8B replay protections remain outside this proposal. |

## Proposed contract

- Add a separate, explicit comparison section in **Algorithms → Analysis history**. Present two labeled native selectors for retained Degree Distribution records that currently match the Scope 8D filters. Show the comparison only after the user chooses two distinct eligible records. Leave the existing single-record inspection, details and controls in place. Neither choosing a row for comparison nor clearing the pair drives the ordinary inspection selection.
- Resolve both selections from the active project's current supplied history array. Require the active project ID and exact owner match, completed schema version 1 CPU Degree Distribution records, and a version 1 `CPU_OUTCOME` with the matching algorithm. Use the existing validated records and apply a narrow display guard for missing or invalid summary fields. Use the record ID and record SHA-256 together for selection identity. Avoid additional store reads, validation transactions, hashing or deep copies.
- Show recorded **vertex count**, **minimum incidence degree**, **maximum incidence degree** and **mean incidence degree** side by side. Incidence degree means the number of containing hyperedges per vertex as defined by the existing algorithm. Show completion time, location-independent row identity, Local or Imported / unverified origin and preview status for each record. Make duplicate timestamps distinguishable in option labels without using raw payload text. Render values as text. Present recorded values as evidence and omit rankings, recomputation, per-vertex joins and numerical deltas in this first slice.
- State whether the two **recorded analysis input digests** match, differ or are unavailable. A match describes the stored input identity only and grants no current-input authority. Preserve provenance and make differing-input comparisons descriptive. Imported evidence and stored digests convey no authentication of computation or authorship.
- Keep comparison state transient and scoped to the current mount. If either selected record leaves the visible validated set, changes digest, or the ready snapshot becomes unavailable, close the comparison and clear both selections. Reset on owner switch, remount and reload. An existing cross-tab stale indicator still applies. The panel sees its supplied snapshot and status rather than a new live subscription. Immediate cross-tab invalidation before the supplied snapshot changes would need a separate interface decision.
- Use accessible labels, stable keyboard order, a readable narrow layout, and focus recovery when controls disappear without moving focus out of an active dialog. Comparison opens no confirmation and exposes no rerun, delete, clear, import, export, graph, parser, Apply or native actions of its own. The existing history actions and their owner, revision, digest and current-input checks remain the only paths to those effects.

## Proposed implementation boundary

| Change | Path | Responsibility |
|---|---|---|
| Modify | `src/components/AnalysisHistoryPanel.jsx` | Pass visible validated rows and display status to the comparison view and preserve the existing owner key, history interaction and focus behavior. |
| Modify | `src/components/AnalysisHistoryPanel.css` | Style the compact, responsive comparison inside the existing panel. |
| Add | `src/components/AnalysisHistoryComparison.jsx` | Own the transient pair, eligibility rules and text-only projection. Receive no store or execution callbacks. |
| Add | `tests/candy-scope8e-history-comparison.test.mjs` | Cover the mounted comparison contract and existing authority boundaries. |
| Add | `docs/CANDY_SCOPE8E_HISTORY_COMPARISON.md` | Document metrics, lifetime, provenance and limits. |

This is a proposed five-path allowlist for a later freeze. The existing persistence schemas, coordinator, store, session, portability codecs, App and WorkspaceExperience wiring, algorithm, dependency files, workflows and launchers are outside it. So are Assistant prompts, local model service, Runtime, CUDA, release and prior evidence. A separate decision is needed if the proposal requires changes to any of these interfaces.

## Source findings and review limits

- `src/components/AnalysisHistoryPanel.jsx:8` derives the visible rows and `src/components/AnalysisHistoryPanel.jsx:19` tracks a single inspected record. `src/components/WorkspaceExperience.jsx:88` keys the scene to the active owner.
- `src/algorithms/degreeDistribution.js:11` computes incidence degree and produces the stored scalars. `src/persistence/analysisHistorySchema.js:94` validates the bounded degree result shape, with finite nonnegative summary fields. Its digest checks protect integrity and do not make imported claims authoritative. `src/persistence/projectStore.js:243` reads only the requested project and verifies the envelope before the coordinator publishes the owner-scoped snapshot.
- `src/persistence/analysisHistoryCoordinator.js:10` guards fresh reads against owner loss. `src/persistence/workspaceResumeCoordinator.js:105` marks foreign changes in the owning view. The history panel does not take that flag directly. Future comparison therefore inherits snapshot semantics unless a separate interface change is approved.
- `src/persistence/projectSession.js:43` and `src/App.jsx:3824` retain destructive and rerun guards. The proposal can stay on the read side of those boundaries.

This readiness pass inspected committed source, Git identities and prior scope decisions. It ran no application tests, model probes or security scan. The user reports that WSL Ollama 0.40.2 and real qwen3:8b are operational after restart. The service was left alone. The original worktree and its untracked Scope 6D/6E data were outside the investigation and write scope. No implementation or publication was authorized.
