# Scope 8E proposed scope for contract freeze

**Feature.** Compare two retained Degree Distribution results side by side within the active project. The proposal is limited to a transient, read-only inspection surface.

## Proposed file boundary

| Change | Repository path |
|---|---|
| Modify | `src/components/AnalysisHistoryPanel.jsx` |
| Modify | `src/components/AnalysisHistoryPanel.css` |
| Add | `src/components/AnalysisHistoryComparison.jsx` |
| Add | `tests/candy-scope8e-history-comparison.test.mjs` |
| Add | `docs/CANDY_SCOPE8E_HISTORY_COMPARISON.md` |

Any other file requires separate review. The panel passes only its supplied validated records, current visible filtered rows, owner identity and history status. The comparison receives zero coordinator, storage, model, Runtime, execution or mutation capabilities. It adds zero IndexedDB reads or subscriptions and makes zero changes to workspace-level wiring.

## Eligibility and display

- Require a nonempty active owner, ready history and membership in both the supplied validated record set and visible rows, using the full `(recordId, sha256)` identity and exact owner match. Require two distinct record IDs.
- Accept only completed schema 1 records with schema 1 `CPU_OUTCOME` payloads, CPU backend, `degree_distribution` in the record and payload, and valid scalar summary values. Require a nonnegative safe integer `totalVertices` and nonnegative finite numeric `min`, `max` and `avg`. Reject malformed or coerced scalar values.
- Display the four stored scalars directly, including legitimate zeros and recorded numeric precision in `avg`. Numeric display preserves the decoded value without another rounding step. Use the heading or description “Degree counts the hyperedges containing a vertex.” The measure is incidence degree.
- Show recorded completion time, a disambiguating identifier in each choice and the full local record ID in the comparison, plus Local or Imported / unverified and preview state. Two records with an identical timestamp remain distinguishable. Render all data-derived values as text.
- Compare only the two recorded `input.contentSha256` values. Show Match for equal digests, Differ for unequal digests, or Unavailable if either value is missing or invalid as a SHA-256 digest. The qualified validator normally supplies both. The unavailable state is defensive. A digest match is recorded input identity evidence only. It confers no authorship, execution verification or authority.

## Selection lifecycle and accessibility

- Each selector starts empty. Two explicit, distinct choices are required. Keep this state separate from the existing single-result inspection.
- Clear both selections together whenever the owner changes, the component remounts, status stops being ready, or the eligible visible identity set changes. The latter includes deletion, eviction, clear, loss of eligibility, same-ID changed-SHA, and any addition or removal of an eligible identity through a filter. Reordering or changing a filter while leaving the same eligible set has no effect. An invalid pair must disappear in the same render that receives the invalidating inputs. Prior values cannot reappear without fresh selection.
- Close the comparison when supplied history stops being ready. Any later opening starts empty. Keep selection entirely in transient component state. No persistence, restoration or automatic reselection.
- Give the control and choices accessible names, announce invalidation without stealing focus while the current control is usable, and return focus to a surviving comparison trigger or a stable History target if invalidation removes the focused element. Verify keyboard order, semantic associations, narrow layout and actual 200% zoom.

## Cross-tab snapshot limitation

The surface always identifies these values as coming from the supplied historical snapshot. Tab B can commit a change before Tab A receives updated records. A foreign-change banner may appear while A's history status is still ready and its rows remain last known. The comparison may continue to display that supplied snapshot in this interval. It provides no freshness claim and never presents a comparison as evidence of current durable state. Preserve the existing workspace warning and review controls. Upon a refreshed snapshot or remount, apply the lifecycle rules immediately. When status leaves ready, close and clear even if records are still supplied.

The accepted freshness rule needs no additional subscription, storage read or workspace wiring. A later requirement for immediate cross-tab display revocation before new panel inputs arrive would require separate scope review. It is outside the approved snapshot semantics.

## Deferred behavior

Other analysis families, projected-neighbor metrics, re-aggregation, charts based on recomputation, search expansion, metadata edits, pinning, export/import changes and model or execution integration are outside this proposal. See the [qualification plan](candy-scope8e-qualification-plan.md) and the [audit's acceptance details](candy-scope8e-readiness-audit.md). For post-promotion closure after separately authorized promotion, require successful mandatory CI bound to the resulting live main revision and tree.
