# Scope 8E frozen implementation contract

**Mode** — Contract freeze evidence only. Implementation, evidence publication and runtime qualification require separate authorization.

## 1. Qualified starting point

| Identity | Value |
|---|---|
| Repository | `TharunSwaminathan/hypergraph-converter-v7.3.14` |
| Readiness worktree | `C:\Users\tharu\OneDrive\Documents\Candi\hypergraph-converter-v7.3.15-scope8e-readiness` |
| Branch | `candy-integration-scope8e-readiness` |
| Qualified Scope 8D baseline | `6d8e73db142eec249aa9a1cbabc70ffb11be30d0` |
| Qualified tree | `6758fb88dbdc63dd378a337011e5d8b84c1cd3d2` |
| Protected annotated tag | `candy-integration-scope8d-history-search-qualified` |
| Tag object | `c443788a6a119860ee7131adf434a09e3fa55adc` |
| Peeled tag target | `6d8e73db142eec249aa9a1cbabc70ffb11be30d0` |
| Protected Scope 8D readiness commit | `f7260d5cc563be764daaddc2b4697a38139e7d8e` |
| Failed Scope 8B commit, permanent NON-PASS | `2d5ae411dfe3dcff73dde18ab0197d22b8cf2fe6` |

The ten physical readiness receipts and five-path proposal passed external review and were reverified at freeze. Local `main`, `origin/main` and live remote `main` matched the qualified baseline. The companion [freeze inventory](candy-scope8e-freeze-inventory.json) enumerates every protected tracked entry, the existing paths' Git blob and physical worktree identities, and the complete preflight receipts.

## 2. Feature and exact file boundary

Provide read-only comparison of exactly two distinct retained Degree Distribution results within the active project. This is a transient presentation-only feature in **Algorithms → Analysis history**, built on Scope 8D search and filters.

| Operation | Repository path |
|---|---|
| Modify | `src/components/AnalysisHistoryPanel.jsx` |
| Modify | `src/components/AnalysisHistoryPanel.css` |
| Add | `src/components/AnalysisHistoryComparison.jsx` |
| Add | `tests/candy-scope8e-history-comparison.test.mjs` |
| Add | `docs/CANDY_SCOPE8E_HISTORY_COMPARISON.md` |

The two existing paths are present as blobs in the baseline tree. The three additions are absent. All other paths are protected. If implementation needs an additional path, stop and request separate scope-boundary review.

## 3. Eligibility

Use the supplied validated snapshot. Require a nonempty active project owner, supplied status exactly `ready`, exact owner equality, and membership in both the current supplied validated history and the current visible filtered rows by full `(recordId, sha256)` identity.

Each eligible record must be completed, use schema version 1 and `CPU_ALGORITHM`, have CPU execution and record algorithm `degree_distribution`, and contain a schema version 1 `CPU_OUTCOME` payload with algorithm `degree_distribution`. Require a nonnegative safe integer `totalVertices` and finite, nonnegative numeric `min`, `max` and `avg`. Reject malformed values without coercion. The chosen records must have different record IDs.

The defensive display guards supplement existing persistence validation. Consume the existing validated data without adding validation transactions, digest recomputation, deep-copy pipelines or storage access.

## 4. Selection lifecycle

Both selectors start empty. Comparison state is transient and independent of ordinary single-record inspection. Clear both choices together on owner change, remount, page reload, supplied status ceasing to be ready, or **any change to the set of visible eligible `(recordId, sha256)` pairs**. This includes:

- A new or removed eligible record, even if both selected records remain eligible.
- A changed SHA for an eligible record with the same ID.
- Deletion, eviction, clearing or filtering that changes the set.

Use order-independent set equality. Preserve both choices if the set is unchanged, including reordering, equivalent filter edits and changes to unrelated ineligible records. The comparison output disappears in the same render that receives invalidating inputs. A delayed effect alone is insufficient. Returning to ready, widening a filter or reintroducing a removed record cannot revive a cleared pair. Selection is never persisted, restored or made automatically.

## 5. Display and interaction

Provide a separate section titled **Compare Degree Distribution results**, with native selectors named **Result A** and **Result B**. Require two different eligible IDs before showing output. When fewer than two eligible records are available, show an explanatory message and no comparison output. Provide an explicit **Clear comparison** control that clears both choices while leaving the filters and ordinary inspected result in place.

Show these recorded scalars side by side in a comparison table.

| Label | Recorded field |
|---|---|
| Vertex count | `totalVertices` |
| Minimum incidence degree | `min` |
| Maximum incidence degree | `max` |
| Mean incidence degree | `avg` |

Display the explanation “Degree counts the hyperedges containing a vertex.” Preserve valid zeros and recorded numeric precision. Display the stored values directly. Computation, rerounding, rankings, numerical deltas, per-vertex joins and metric reinterpretation are outside the display contract.

Show the recorded completion time, full local record ID, **Local** or **Imported / unverified** provenance, and recorded preview-input status for both records. Use local identity in selector labels to distinguish duplicate timestamps. Render all data-derived values as text. Raw HTML and data-derived navigation URLs are prohibited.

Keep the existing query, backend and origin filters, result list, inspection details, rerun and destructive controls available with their established behavior.

## 6. Recorded input identity

Compare only the two recorded `input.contentSha256` values. Show **Match** when both are valid SHA-256 values and equal, **Differ** when both are valid and unequal, and **Unavailable** when either is absent or malformed. Upstream validation normally supplies both valid digests. Unavailable is a defensive fallback.

Describe digest equality as recorded input identity only. It grants no authorship or execution authentication, current graph equivalence, or authority for rerun, Apply, storage mutation or native execution. Always preserve Imported / unverified provenance, including when the two digests match.

## 7. Cross-tab snapshot semantics

Use persistent wording identifying the result as read-only historical snapshot data. The comparison describes the supplied records. A second tab may modify or delete records before replacement rows reach this panel. The existing workspace stale warning can appear while supplied history status remains ready. In that interval the comparison may display the last supplied ready snapshot.

Fresh storage validation, immediate cross-tab revocation and current durable-state accuracy are outside the display guarantees. When replacement records arrive, apply eligible-set invalidation immediately. If the supplied status stops being ready, close the comparison output and clear both choices even if prior rows remain available. Preserve the existing workspace stale warning and authority guards. Immediate revocation is deferred. New subscriptions, BroadcastChannel handlers, polling, coordinator calls and storage reads are outside this contract.

## 8. Authority and side effects

The comparison component receives four data-only inputs. Supply active project identity, history status, the supplied validated records and the visible filtered rows. Store, coordinator, confirmation, model, Runtime, rerun and destructive-action capabilities remain outside the component.

Comparison interaction and invalidation must produce zero attributable IndexedDB reads, IndexedDB writes, network requests, algorithm execution, native Runtime calls, Assistant requests or confirmation requests. They must leave graph, project, replay ledger, retained memory and model settings unchanged.

Preserve existing explicit actions and their owner, revision, compare-and-swap, digest, current-input and native readiness guards. Positive controls must show that instrumentation can detect the expected effects of existing explicit actions.

## 9. Accessibility

Use accessible selector names, semantic table headings and logical keyboard order. Announce invalidation and unavailable states without repeated announcements of unchanged state. Preserve focus when its control stays usable. If invalidation removes the focused control, restore focus to a surviving comparison control or stable History target. An open confirmation dialog retains focus.

Keep controls usable in narrow viewports and at actual 200% Chrome zoom, without clipping. Use the existing Analysis history styling and dependencies.

## 10. Non-goals

Other algorithms, live graph comparisons, numerical differences or rankings, recalculated histograms, per-vertex joins, favorites, notes, labels and pinning are out of scope. The boundary also excludes persistence schemas, retention and replay changes, import/export changes, Assistant integration, model configuration, Runtime and CUDA, application-level workspace wiring, immediate cross-tab revocation, unrelated fixes and refactoring.

## 11. Future qualification gates

The [qualification plan](candy-scope8e-qualification-plan.md) is incorporated at 3384 bytes and physical SHA-256 `9ac5dccc9df20a29b548a9068af5aed9f18a97c7c3fb8ae216a85436200301c5`. The [readiness audit](candy-scope8e-readiness-audit.md) adds acceptance details at 4723 bytes and physical SHA-256 `53b1a966668254889767c84bfbeac715e442b060673971b4873cb6fd16aea932`.

A gate passes only when all its stated observations and receipts are present and pass for the authorized stage. A failed, missing, skipped or incorrectly attributed required check blocks that stage. Keep proposed-source, exact committed-source and post-promotion results separate. Record native results and injected or mocked results separately. No implementation or runtime qualification was performed for this freeze.

| Gate | Required pass evidence |
|---|---|
| Q01 — Mounted component and eligibility | Use mounted tests for two distinct eligible completed records and the no-output states with zero or one eligible record, one choice or a duplicate ID. Reject null or wrong owner, non-ready history, absent membership in either input set, wrong schema, type, backend, family, payload kind or algorithm, and malformed or coerced scalars. Clear comparison without altering filters or the separate inspected result. |
| Q02 — Strict selection lifecycle | Exercise owner change, reload, remount and every transition away from ready. Replace an eligible record with the same ID and a different SHA, and add or remove an unrelated eligible identity while both choices remain eligible. On invalidation, both choices and output must be gone in the same render, with no revival after ready returns, a filter widens or a record returns. Preserve choices after reordering, equivalent filters and unrelated ineligible changes. |
| Q03 — Recorded values and provenance | Require correct side-by-side recorded vertex count, min, max and mean, including zero and higher decoded precision. Require completion time, full local ID, duplicate timestamp disambiguation, preview status and text-only rendering. Verify Match, Differ and defensive Unavailable, and retain Imported / unverified even when digests match. |
| Q04 — Native Chrome, persistence and project isolation | Use an isolated Chrome profile and real IndexedDB. Compare local results, then use an actual import into a history-only project and Resume to compare imported results. Switch projects A/B/A and cover deletion, eviction and clear. Only current eligible records may be shown. Keep native observations distinct from injected records, simulated storage outcomes and test doubles. |
| Q05 — Native two-tab stale snapshot | In two same-origin Chrome tabs, commit a history change in B and distinguish the existing stale indication in A from delivery of replacement rows or remount. If A still has a ready snapshot, it may display it with the historical label. On updated input or non-ready state, enforce Q02. Revalidate stale write and destructive-action rejection. Identify injected replacement and same-ID changed-SHA scenarios separately from native observations. |
| Q06 — Isolation and controls | Instrument comparison open, selection, clear and invalidation. Require zero comparison-attributable IndexedDB reads or writes, network requests, algorithm, Runtime or Assistant calls, and confirmation requests. Compare graph, project, replay ledger, memory and settings before and after. Explicit existing actions must produce their expected positive signals and retain owner, revision, CAS, digest, current-input and native readiness guards. Verify ordinary history inspection stays independent and existing search, filters, list, details, rerun and destructive interactions retain behavior. |
| Q07 — Accessibility and layout | Inspect the accessibility tree for the section, native Result A and Result B selectors, status and semantic table headings. Verify keyboard order, usable focus preservation and recovery, and no focus theft from an open confirmation dialog. Require readable, operable controls in a narrow viewport and at actual 200% Chrome zoom. |
| Q08 — Real local qwen3:8b | During authorized qualification, use the already running local service and record actual qwen3:8b continuity through an explicit user action. Require the expected model response and unchanged model settings, reconnect OFF where configured, and retained Assistant memory and context. Comparison must send zero model requests or context. Separate the real request from mocks and passive observations. |
| Q09 — Source inventory and regression suites | Require exactly the five approved changes against the qualified parent, an exact path and file identity inventory, clean diff checks and focused Scope 7A through 8E regression passes. Install clean dependencies with npm ci and pass the complete source suite. Record discovered and passing counts, exit codes and snapshot or candidate identity. |
| Q10 — Portable extraction and repository gates | Use the existing portable producer and independent verifier and validate payload hashes and provenance for the claimed stage. Require deterministic byte equality for clean versus populated packaging. Extract into a fresh Git-free directory, run npm ci and pass the full extracted suite. In both source and extraction require lint, production, GitHub Pages and relative builds to pass and the production audit to report zero vulnerabilities. |
| Q11 — Scoped security review | Review imported evidence and digest semantics, owner isolation, stale snapshots and CAS, safe text and focus, and all storage, execution and Assistant boundaries. Require zero unresolved Critical, High or Medium findings. Report live CUDA as NOT REQUIRED / NOT CLAIMED. Report the automated security seal as NOT RUN / NOT CLAIMED unless separately authorized and actually executed. |
| Q12 — Exact committed candidate and CI | In the separately authorized committed phase, verify the candidate SHA, direct parent, all five path and blob identities, and complete candidate tree against the qualified source. Require every designated push and PR check completed successfully with exact candidate binding. If a workflow checks out a synthetic merge, verify its ordered parents and complete recursive tree equality with the candidate before crediting results. Record runs, attempts, event, evaluated SHA and required job outcomes. |
| Q13 — Commit-bound portable archive | Produce a fresh archive from the exact committed candidate, then independently verify the source commit and payload. Record SHA-256, bytes, entry counts and verification level. Revalidate clean/populated reproducibility and the required fresh Git-free extraction gates against this archive. Proposed-source receipts alone cannot satisfy this gate. |
| Q14 — Protected history and final main workflows | Verify that the qualified baseline and protected refs, tags and prior PASS/NON-PASS evidence are preserved throughout candidate qualification, with main on the baseline through that phase. After separately authorized promotion, verify the resulting live main SHA and tree and require all designated main workflows to complete successfully for that revision. Record event, run IDs, attempts and outcomes before closing post-promotion qualification. |

## 12. Recovered readiness evidence

| Physical file | Bytes | SHA-256 |
|---|---:|---|
| [candy-scope8e-current-state.md](candy-scope8e-current-state.md) | 3918 | `de3992ecc00762f55f23bd8bd0310f6ea32a339564b1300923a3362622e3aed3` |
| [candy-scope8e-final-inventory.json](candy-scope8e-final-inventory.json) | 6200 | `c1798aa7b0e98367674fe77f5acfd683787e3827ebdc23660bfdd7c7e488cd1c` |
| [candy-scope8e-final-inventory.sha256](candy-scope8e-final-inventory.sha256) | 101 | `1fb6a4d223984e53c76b5c58ee373fadb71026e8a86797f25a48313183d5ec9f` |
| [candy-scope8e-gap-register.json](candy-scope8e-gap-register.json) | 6839 | `cbf070dc474c3496d13afefd109f4b9a41f29551ca6b33337fb1c260505de295` |
| [candy-scope8e-proposed-scope.md](candy-scope8e-proposed-scope.md) | 5270 | `abd8cd45a79c841bffda107600155d24fe54981ed49f8e2ab828d581b6f37217` |
| [candy-scope8e-qualification-plan.md](candy-scope8e-qualification-plan.md) | 3384 | `9ac5dccc9df20a29b548a9068af5aed9f18a97c7c3fb8ae216a85436200301c5` |
| [candy-scope8e-readiness-audit.md](candy-scope8e-readiness-audit.md) | 4723 | `53b1a966668254889767c84bfbeac715e442b060673971b4873cb6fd16aea932` |
| [candy-scope8e-readiness-inventory.json](candy-scope8e-readiness-inventory.json) | 4585 | `18d123a9cb474d9a10a7a5b814a3b9f5f71017dea263f92aa7fe78452f99d92a` |
| [candy-scope8e-readiness-report.md](candy-scope8e-readiness-report.md) | 7758 | `4c3c8ce3b75519ef1a0f51ca406c3a4e86014de8376b4c11de922a127b427ee4` |
| [candy-scope8e-threat-model.md](candy-scope8e-threat-model.md) | 5516 | `459259569e6f3ff2798fe3a982c109cf0252f6b3e69c2d776d60bfa223080267` |
