# CANDI Scope 8F — frozen implementation contract

**Mode:** Phase B contract freeze. The user has accepted the independent Phase A review and authorized only these three additive freeze evidence files. Implementation and execution of qualification require later explicit authorization. All Q01–Q14 obligations below are frozen requirements, currently NOT EXECUTED for Scope 8F.

## 1. Authority and baseline

| Identity | Frozen value |
|---|---|
| Repository | TharunSwaminathan/hypergraph-converter-v7.3.14 |
| Detached readiness checkout | C:/Users/tharu/.codex/worktrees/scope8f-readiness/hypergraph-converter-v7.3.14 |
| Qualified baseline | 06cc7e1104bc743cb15877c19315a7c21e133a09 |
| Tree | d4c671ede61153d031a7e7d247f2c419aff3f03e |
| Annotated tag | candy-integration-scope8e-history-comparison-qualified |
| Tag object | 098b48efdb30df37444a839fbb550498062b9a61 |
| Peeled target | 06cc7e1104bc743cb15877c19315a7c21e133a09 |
| Phase A inventory SHA-256 | 174f22e017709a0fe5667f59868f7fb084ca971d0354d3af085ad39028bb04b4 |
| Protected historical subset | 1,446 entries; SHA-256 34e5138c6d2f0b57375bdc9c937fb2bc2ee4828c52f2a73a135e075609a22546 |
| Previously qualified exact-SHA inventory | b06aded256f5184708d3ce580427ada1ef1a9ac2be5e2af0f0d8ff5a33d6426d |
| Scope 8E promotion inventory | 1f4789f2e8046545207dd1d938d943c78e72b5c11110c987159ccdcba731c95a |
| Historical commit-bound archive | 0bbbe6bf93d25adc1308dbf991abf9f6f68afdf8b3a960cbd308b83abd1e5e30 |

Phase A eleven files, existing frozen readiness and qualification evidence, PASS/NON-PASS records, 46 local tags and 79 selected remote refs are preserved. Live main and origin/main remain at the baseline. Local main in the original checkout remains at the Scope 8D parent. The historical Scope 8B failed commit 2d5ae411dfe3dcff73dde18ab0197d22b8cf2fe6 remains permanently NON-PASS. The prior archive and runtime results are historical qualification evidence, not results of Scope 8F.

## 2. Approved decisions and exact path boundary

| Decision | Approval |
|---|---|
| Feature | Read-only comparison of two retained Connected Components outcomes. Degree Distribution remains the default. Exactly two supported families: degree_distribution, connected_components. One family and one pair at a time. |
| Fields | Recorded count, first 12 saved sizes, explicit omitted count, completion time, full local record ID, origin, preview, recorded graph type and input-digest comparison. |
| Structural guard | Mandatory CC-only per-record partition and map consistency validation in presentation. Existing schema and persistence unchanged. |
| Graph types | Allow descriptive comparison of Hypergraph and DynamicHypergraph snapshots with distinct recorded type labels. |
| Lifecycle | Native labelled radio group, transient family and pair, same-render invalidation and preserved stale-ready semantics. |
| Qualification | Q01–Q14 plus mandatory G05, lifecycle, accessibility and isolation additions below. |

| Operation | Exact path | Baseline mode | Baseline blob | Canonical bytes | Canonical SHA-256 |
|---|---|---|---|---:|---|
| MODIFY | src/components/AnalysisHistoryComparison.jsx | 100644 | 523b9087a2c52a4145936a72f73ec84d79f7db2a | 6196 | 6724aaf721d7b1e2c9ca8039653748f245c4cbbdd92c13f715c0eca935958b18 |
| MODIFY | src/components/AnalysisHistoryPanel.css | 100644 | 9b3859ed419e60200a1af3f69e005c47ee8238cb | 2487 | fb294fb59e379cf23ad65c5081e3c3ec266dd1c9311f83f7dbc80cd3a09c3b5f |
| ADD | tests/candy-scope8f-history-comparison.test.mjs | Absent | Absent | — | — |
| ADD | docs/CANDY_SCOPE8F_HISTORY_COMPARISON.md | Absent | Absent | — | — |

All remaining 1,449 existing baseline entries are protected by exact mode and blob in the freeze inventory. The earlier 1,446-entry historical subset remains verified against its original digest. These are distinct protection boundaries. Git canonical bytes are authoritative; the freeze inventory also records observed physical working-copy sizes and hashes, which may have checkout line ending conversion. No fifth path is authorized. If required later, stop and obtain separate explicit boundary approval before changing it. In particular, AnalysisHistoryPanel.jsx, tests/candy-scope8e-history-comparison.test.mjs and all existing tests, persistence schemas/coordinators, portable formats, algorithms, graph/App, Assistant/model, Runtime/CUDA, package producer/verifier, workflows, dependencies and lockfiles remain byte-identical to baseline.

## 3. Existing boundary and scientific interpretation

The presentation receives exactly the existing four data-only props (projectId, status, records, visibleRows). Preserve the canonical/visible selection relationship and parent panel action separation. Source anchors: src/components/AnalysisHistoryComparison.jsx:1-125, src/components/AnalysisHistoryPanel.jsx:9-20,40-51,59-78,125-131, src/App.jsx:3753-3755,3824-3847.

Connected Components (src/algorithms/connectedComponents.js:15-44) collects components from the hyperedge membership incidence index using the undirected two-section semantics. Vertices absent from all memberships are not represented (src/graph/incidenceIndex.js:9-12,53-59). A singleton membership can yield size 1. Empty input to the pure algorithm yields no components; ordinary useAlgorithms Run requires nonempty hyperedges (src/hooks/useAlgorithms.js:75-90). Record schema 1 stores algorithm/components/vertexToComponent/count, with each component's id, vertices, size and color, and normalized Map as mapEntries. IDs and colors are run-local; source sorting and palette reassignment convey no stable component matching. Imported arrays need not follow producer sorting.

The comparison describes two recorded snapshots, with no inference about correspondence, split/merge lineage, temporal evolution, graph equivalence or current active graph. Both graph types use the existing CPU membership snapshot semantics. Stored digest comparison gives recorded input identity information only. It confers no execution-origin/authorship proof or authority.

## 4. Eligibility — normative

Exactly two distinct eligible records must be selected before any comparison table appears. Nonempty active project identity and ready status. Use the existing duplicate-safe canonical and visible maps keyed by recordId. A duplicate ID anywhere in either supplied collection is ambiguous even with identical hashes or across families; disqualify the identity. Eligible canonical record must belong to the active owner, visible row must also belong to that owner and have exact same ID and SHA-256 (syntactically valid lowercase 64 hex record digest). Read all displayed metadata and values solely from canonical record. Do not trust filtered-row payloads. Existing validated snapshot is the hash/ownership trust boundary. No new cryptographic verification, storage access or graph access in presentation.

For Connected Components, require record schemaVersion 1, status completed, analysisType CPU_ALGORITHM, execution.backend CPU, algorithm connected_components, payload schemaVersion 1, kind CPU_OUTCOME, data.algorithm connected_components. Null startVertex and targetVertex, supported recorded graphType Hypergraph or DynamicHypergraph, valid completion metadata and provenance under the existing schema (analysisHistorySchema.js:72-93). Retain full local record identity, recorded completion timestamp, boolean preview, and Local/Imported provenance as supplied by validated record. Missing or malformed recorded input.contentSha256 is the defensive Unavailable digest case. Do not upgrade imported trust. Require the structural guard in section 5. Unsupported/malformed injected CC data cannot produce a table or crash the component.

For Degree Distribution preserve existing isDegreeResult eligibility exactly, including existing injected fixture behavior (source lines 16-28). Do not apply the new CC structural or metadata predicate to Degree records. Current heading/region, status messages, direct numeric values, selectors, tuple identity, order and precision all remain qualified behavior. No additional family accepted.

## 5. G05 structural consistency closure — normative

Source-observed limitation: analysisHistorySchema.js:87-93 validates component array/count, size/membership length, serialized mapping key uniqueness/range and record shape. The present reader does not prove positive sizes, unique contiguous component IDs, global unique membership, complete mapping or corresponding membership-to-ID assignments. This is a static limitation identified in Phase A. The approved comparison-specific check rejects internally incoherent historical CC summaries without altering accepted records or inspection behavior. Actual correctness of graph analysis or authenticity remains outside the check.

For each canonical CC record:
1. Validate count as safe nonnegative integer and equal to length of a dense component array.
2. Each component ID is a unique safe integer, 0 <= id < count. Thus the set covers the entire index range. Array position need not equal ID. No required size order.
3. Each component in a positive-count outcome represents a nonempty set: positive safe integer size equals dense vertices array length. Zero-size component invalid. Zero-count outcome is separately valid.
4. Each member is a string, with no coercion. Reject sparse arrays, holes, malformed entries and unsupported nested structure.
5. No member repeats, either within a component or across the complete recorded partition.
6. vertexToComponent must be the supported serialized mapEntries representation. Each dense entry is exactly a vertex string and valid safe integer component ID within range. Unique key per entry; no malformed, sparse, duplicate or out-of-range entries.
7. Each recorded member exists in the mapping with its corresponding component ID.
8. No extra mapped vertices. Equality of mapping and recorded member sets plus matching IDs establishes consistency.
9. Count 0 requires empty component array and empty mapEntries. Render zero and absence of sizes, without fabricating a zero-size component.
10. Malformed, sparse, oversized or unsupported injected structures fail closed without crashing. Guard plain bounded structures and required nested values before traversing them. Reject unsafe data types, accessors or cyclic/exotic injected structures rather than evaluating untrusted values.

Use bounded linear Set/Map checking within a single record (work proportional to component/member/map entries inside existing limits). No cross-record vertex joins, recomputation, active graph inspection, graph reconstruction or sorting sizes. Validate any supplied ignored-for-display component properties only to establish supported schema shape, never render color/vertex/ID values. Respect existing qualified bounds from src/persistence/analysisHistorySchema.js:8,25-43,73,109-121 and src/persistence/storageSafety.js:22 onward: 24 retained records, 256 KiB/record, record validation depth 20/nodes 30,000/array 10,000/string 60,000; 2 MiB/project, 8 MiB/application, 512 ledger, envelope validation depth 22/nodes 50,000/array 10,000/string 60,000. Existing capture normalization uses its existing depth/node limits; do not introduce a smaller comparison retention limit or use capture limits to invalidate otherwise admitted retained records. Enforce appropriate existing record/collection bounds against over-limit controlled stimuli. Twelve is only the display-list limit. Implementation may reuse pure bounded data checks within this allowlist provided they do not add storage/crypto/network side effects or alter Degree behavior.

Record validation already handles storage-side SHA-256 and provenance. Comparison consistency does not prove connectivity, truth, correct analysis or authenticated provenance. Ineligible records remain intact and ordinary inspection continues. No migration, repair, re-sealing, schema change or new persistence.

## 6. Presentation and accessibility — normative

One labelled native radio group with Degree Distribution and Connected Components choices; default degree_distribution on mount/reload/project change, available even if history is unavailable or fewer than two eligible records. One active family at any time. Native uniquely named group, keyboard operability, radio group exposed to Chrome AX tree, accessible region named for active family. Preserve Degree region "Compare Degree Distribution results", qualified status behavior, exact Result A and Result B select labels and A/B/Clear order, semantic headers, recorded vertex count/minimum/maximum/mean incidence degree and stored numeric precision. Preserve qualified focus behavior including ordinary inspection.

For CC use named region "Compare Connected Components results" with read-only historical snapshot label. Show recorded count (0 valid), each side's independent list of first 12 component sizes in saved array order, explicit number of omitted components when count > 12. At 12 omit nothing; zero count conveys no recorded components. Independent lists in side-by-side cells or equivalent accessible structure do not align list positions as corresponding components. Full local ID and recorded completion timestamp, Local or Imported / unverified, preview Yes/No, recorded graph type. No derived vertex totals, extrema, histograms, differences, percentages or ranking. No membership text, component IDs or colors. Data as text only; no HTML, data-driven style/colors or navigation links. No rounding or coercion of recorded values.

Recorded input digest comparison uses two valid stored lowercase 64-hex values: Match if equal, Differ if unequal, otherwise Unavailable. Preserve 8E explanatory warning: recorded input identity alone cannot authenticate authorship or execution, establish current graph equivalence or grant rerun/Apply/storage/execution authority. Both graph types may be compared descriptively with labels, no claim of equality beyond digest semantics.

Keep polite atomic comparison status within named region including unavailable and invalidation state, meaningful names for family group, A/B and clear. Native semantic table column/row headers. Preserve logical keyboard order (family chooser before pair; A then B then Clear), retain focus if control survives; when removed, existing parent focus handling can recover to stable history search, with usable family control as appropriate. Existing .analysis-history__comparison-controls focus boundary is mandatory (AnalysisHistoryPanel.jsx:40-51,69-78); verify using parent unchanged. Never steal focus from confirmation dialog. Narrow viewport and actual 200% Chrome zoom must keep labels, controls and independent bounded lists operable without comparison-added overflow or clipping. No speech claim unless tested.

## 7. Lifecycle and authority isolation — normative

Comparison family and pair exist only in mounted UI. Context is active family, owner, ready state and sorted active-family eligible full ID/SHA tuple set. Any family change clears both, and Degree -> CC -> Degree cannot restore pair. Project change/mount/reload returns Degree and empty pair. Non-ready clears pair in same render, chooser persists. Any active eligible tuple added/removed/replaced (including unselected row or same ID changed SHA) invalidates both before commit. Widening filters or restoring old bytes never resurrects them. Equivalent filters/reorders with same eligible set retain choices. Exclusively inactive-family or ineligible changes preserve valid active-family pair unless ambiguity changes active eligibility. Explicit Clear leaves family, filters, ordinary inspector, stored state and graph unchanged. Do not cache family-specific selection. Same-render invalidation with StrictMode commit probes; no stale intermediate table.

Last supplied ready historical snapshot may remain visible if workspace owner stale warning appears and replacement history has not arrived. Preserve existing label and stale warning. On non-ready status or refreshed changes, invalidate under same context rules. No promise of immediate cross-tab revocation, new subscriptions, polling, or fresh storage checks.

No comparison-triggered algorithm, rerun, graph replacement, Apply, parser or CUDA execution; no change to stored records, persistent state, workspace, graph, ledger, model configuration, memory, pending action or confirmations. No storage reads/writes, LocalStorage/sessionStorage, network/bridge/Runtime/model request or Assistant context access. No capability props or execution imports. Existing explicit Run/rerun, inspection, destructive review and portability remain separate and retain owner/revision/CAS/digest/confirmation/native-readiness protections. Existing stale tab cannot regain authority through pair selection. Positive controls must prove instrumentation detects the existing explicit actions. No user projects, settings or credentials used for future tests.

## 8. Frozen threat controls and remaining limitations

The verified Phase A threat model (candy-scope8f-threat-model.md, 24 threat rows) and gap register (candy-scope8f-gap-register.json, G01–G27) are incorporated without changing their historical statuses. G05 closure is required by section 5; structural guard is a comparison eligibility rule. G25 presentation decision and G26 radio/accessibility decision are approved by this freeze. The future implementation still must validate every applicable threat control. Cross-project leakage, same-ID substitution, duplicates, malformed shapes, provenance, future schema, unavailable digests, stale/remount/non-ready/filter/reset, zero and bounded record handling, safe rendering, scientific interpretation, mutation, persistence, execution, model/Assistant, and portability isolation are covered by sections 3–7 and test gates. Require no unresolved Critical, High or Medium production finding when scoped qualification is eventually performed. The historical nine development-only advisories (two Critical, three High, four Moderate) remain separate maintenance findings. No automated security seal or live CUDA qualification is claimed. Prior Scope 8E evidence is not a substitute for fresh candidate qualification.

Deferred: all additional CPU/CUDA families, numerical differences/percentage changes, ranking, graph reconstruction, per-vertex comparisons or component correspondence/lineage, saved comparisons, pinning/favorites, annotations, history migration, portability formats, research report export, benchmarks, Assistant/model architecture, dependency upgrades. Derived totals/extrema/histograms deferred. No source changes or tests during freeze.

## 9. Frozen qualification additions (mandatory)

The complete Phase A qualification plan and regression matrix are reproduced in section 10. The approved additions here are normative, and the gates require new results at the authorized implementation stage and then at the exact candidate SHA.

| Gate(s) | Mandatory additional evidence |
|---|---|
| Q01/Q03/Q11 | Demonstrate G05 using correctly sealed schema-v1 historical fixtures where applicable, record upstream admission versus CC comparison rejection separately. A shape already rejected upstream requires comparison defensive coverage as controlled injection. Cover each of the ten invariants individually: count mismatch/negative/fractional/unsafe, invalid ID/duplicate/out of range, size mismatch/zero/invalid, non-string member, duplicates within/across components, malformed/sparse mapping entries, missing/extra/duplicate/wrong assignments, zero with nonempty arrays or mapping. Null/malformed nested objects, sparse arrays, unsupported structures, near-limit valid records and over-limit controlled inputs. Validate no mutation of source snapshot. |
| Q02/Q04/Q05 | Both directions of family switch and A/B/A, owner remount, unavailable state chooser, context addition/removal/replacement with same ID different SHA. Inactive-family and ineligible changes alone retain pair. Equivalent filters/reorders preserve; narrowing and widening no revival. Same-render committed DOM probes. Native two-tab delete/eviction and reload with qualified stale snapshot policy. |
| Q03/Q04 | Unsorted imported array (preserve saved order), exactly 12 and more than 12, explicitly omitted count, empty recorded outcome vs native empty-input behavior (separate evidence), native singleton/disconnected, mixed graph-type labels, preview, provenance, full UUID/timestamp, correct Match/Differ/Unavailable. Distinct lists with no implied component correspondence; no totals/extrema/histograms/vertex displays. |
| Q06/Q08/Q11 | Zero comparison-attributable storage reads/writes, network, algorithm coverage, model/Assistant/Runtime/confirmation or mutation activity, no selected IDs in explicit actual qwen3:8b request. Preserve positive control Run/rerun/delete/clear and all existing authority boundaries. |
| Q07 | Actual Chrome AX tree including labelled native radio group and choices, named active-family region, Result A/B, nonignored status inside region, semantic table headers. Focus recovery through existing unchanged parent; preserve open dialog focus. Actual keyboard and 200% zoom/narrow viewport; independent lists and no comparison-added overflow. |
| Q09–Q14 | Exact four paths, unchanged 8E test file and all 1,449 other protected entries, unchanged prior receipts, correct tests count discovered after implementation (317 baseline only), preserve prior failure, proposed source distinguished from commit-bound, exact candidate CI/packaging/promotion only under separate authorization. |

Distinguish static source findings, mounted/StrictMode with doubles, sealed synthetic/adversarial records, native browser operations with real IndexedDB, controlled native stimulus and actual qwen3:8b request. Actual native empty graph cannot be made to pass by injecting a record and calling it a native Run. All outputs bind to immutable proposed source or exact qualifying SHA as appropriate. Qualification gates remain NOT EXECUTED until verified. No automated seal / live CUDA claims.

## 10. Adopted Phase A Q01–Q14 plan and historical regression matrix

The following text reproduces the approved Phase A plan, physical SHA-256 e6a7eb3dd45b0dde2ccf81897298874a898bf92a5c486a4d630433a329261e06. Read in conjunction with the mandatory additions above. References to future qualification remain future conditions. The authorized four-path boundary and approved decisions in this contract supersede the Phase A proposal.

# Proposed Scope 8F qualification plan

Phase A executed static inspection and receipt verification only. All gates below are planned. Future discovered test count must be measured after freeze; 317 is the qualified baseline, not a new expected count.

| Gate | Required evidence |
|---|---|
| Q01 | Freeze exact path allowlist, candidate identity, immutable proposed canonical files and modes. Validate 2 distinct eligible records, mixed families/backend, owner, visible canonical ID/SHA, v1/status/kind/parameters, duplicates, invalid numbers and CC coherence. Mounted tests with StrictMode commit probe. |
| Q02 | Family/owner switches, A/B/A, clear, non-ready loading/writing/error, reload/remount, same ID different SHA, eligible set add/remove/reorder, ineligible change, equivalent and narrowing/widening filters. Same-render reset and no resurrection. Verify existing Degree behavior verbatim. |
| Q03 | Exact count/sizes, first-12 omission, zero record and singleton, ties, disconnected, differing hyperedge snapshots and graph types, full UUID/time/origin/preview, digest Match/Differ/Unavailable, unsafe text injection. No extrema or graph recomputation. Include real algorithm-generated sealed records and synthetically malformed/resealed records explicitly labelled. |
| Q04 | Native Chrome disposable profile, real IndexedDB, explicit Run twice on connected/disconnected/singleton synthetic memberships; actual history-only import/rebase and Resume; A/B/A, preview, mixed families, filters, actual deletion, eviction, clear, restart reload. Distinguish valid empty injected stored fixture from UI empty graph which cannot Run. |
| Q05 | Native two tabs same origin: B deletion/eviction and durable receipt, A stale warning/ready snapshot labelled, stale delete/clear and stale rerun write reject, reload or replacement snapshot clears. Inject same-ID replacement/non-ready states separately. |
| Q06 | Zero comparison-attributable native IDB factory/read/write, network/fetch/XHR, algorithm coverage, Runtime/Assistant and confirmation request; no local/session storage, replay, graph, project, memory/settings differences. Explicit Run, rerun, delete, clear positive controls and unrelated inspector; preserve stale CAS, native review, pending authority and Analyze/Apply. |
| Q07 | Native Chrome full AX tree region, family group, Result A/B, nonignored status child, table headers, keyboard navigation, focus fallback, dialog retains focus under controlled filter changes, actual Chrome 200% zoom/narrow viewport with controls and independent lists, no added overflow. No speech claim unless tested. |
| Q08 | Existing actual local qwen3:8b only, owned bridge, synthetic retained memory, explicit discovery and ordinary real request plus delayed delivery of actual response. Durable reconnect OFF, no comparison leak or extra call, before/after service/model identity. No cloud/fallback or service config changes. |
| Q09 | Immutable proposed/committed source mapping, exact delta, git diff --check and staged diff-check prior to commit. Clean npm ci, full discovered suite, focused 7A–7E/8A–8F, lint, production, Pages workflow-base, github and relative builds, production audit zero. Record commands/counts/logs and full dev audit separately. |
| Q10 | Existing portable producer/verifier unchanged. Proposed-source snapshot clearly labelled; independently compare hashes and clean/populated byte equality. Fresh Git-free extraction, full and focused suites, installs, builds and production audit. Verify excluded private/native evidence and no input changes. |
| Q11 | Manual scoped security review and adversarial gates, 0 unresolved Critical/High/Medium production findings; distinguish dev-tool entries. No automated security seal absent separate authorization. Live CUDA NOT REQUIRED / NOT CLAIMED. |
| Q12 | Candidate commit only after review, exact parent/tree/blobs and remote branch. Draft PR candidate-bound push and PR CPU + three platform CI required successful steps, checkout logs and synthetic merge parents/full tree equality. Preserve cancelled/failed attempts. |
| Q13 | Fresh exact commit-bound portable ZIP from Git objects, independent verifier sourceCommit, mode/member/payload hashes; clean/populated reproducibility, Git-free extracted full suite/build/audit. Record archive SHA-256/bytes/files/dirs/entries. |
| Q14 | Protected history before/after, all prior refs/evidence/failure records invariant, explicit separate authorization for annotated tag and exact fast-forward promotion. Natural main push CPU, platform CI and Pages build/deploy required actual checkout and logs; deployment artifact and asset smoke. No tag or promotion in this readiness phase. |

## Regression protection matrix (existing tests remain byte-identical)

| Area | Existing coverage to preserve | New evidence |
|---|---|---|
| 7A CAS/tombstone/migration/origin/transaction completion | tests/candy-scope7a-{foundation,adapters,origin,mounted}.test.mjs, fixtures/candy-scope7a-browser.* | No new write/storage reads, user scope unchanged. |
| 7B source and graph persistence/physical restart | tests/candy-scope7b-{workspace,mounted,budget-security}.test.mjs, fixtures/candy-scope7b-browser.* | Restart restores history not selection or run; previous 7F interruption qualification stays historical, repeat applicable existing regression tests and owned profile reload. |
| 7C memory and 7D model | tests/candy-scope7c-{memory,mounted,security-retrieval}.test.mjs, tests/candy-scope7d-{reconnect,mounted,profile-probe}.test.mjs, existing fixtures | Real memory request, no reconnect/selection leak. |
| 7E Resume and project isolation | tests/candy-scope7e-{resume,mounted,preferences-store,stale-delete}.test.mjs, fixtures/candy-scope7e-stale-delete-browser.* | A/B/A, clear/unsaved and stale CAS. |
| 8A workspace portability | tests/candy-scope8a-{portability,ui,adversarial}.test.mjs, fixtures/candy-scope8a-browser.* | Export/import retains CC with no authority. |
| 8B durable history, limits, native motif, replay and inspector | tests/candy-scope8b-{history,adversarial,ui,motif}.test.mjs, fixtures/candy-scope8b-browser.* | No storage changes; explicit rerun/delete/clear and native/incremental ineligibility. |
| 8C standalone portability | tests/candy-scope8c-{history-portability,ui,adversarial}.test.mjs, fixtures/candy-scope8c-browser.* | Real import with previously recorded CC, imported / unverified. |
| 8D history search | tests/candy-scope8d-history-search.test.mjs | Search and backend/origin same behavior, no effects. |
| 8E Degree comparison | tests/candy-scope8e-history-comparison.test.mjs; historical native gates N01-N24 and injected cases | Family switching, existing unchanged native degree and StrictMode behavior. |
| CPU traversal/CC and other algorithms | tests/stage4-incidence-traversal.test.mjs, tests/stage4-large-incidence-traversal.test.mjs, full repository runner | Exact recorded outcomes; no algorithm changes. |
| CUDA/action authority | tests/candy-scope5-graph-state.test.mjs, tests/candy-scope5-multitab.test.mjs, tests/candy-scope6e-artifact-route.test.mjs, tests/candy-scope4b1-static-contract.test.mjs, tests/candy-scope4b2-incremental-contract.test.mjs, full runner | Explicit existing guards, no native execution due to compare. |

All paths brace shorthand denotes separately named existing files; fixtures under tests/fixtures. Evidence categories: source-only (architecture, static review, Git identity); mounted/injected (Happy DOM, sealed synthetic records, storage doubles); native (Chrome and real database/profile); controlled native stimuli (injected props/DOM input/timing, delayed real response); actual runtime (existing qwen3:8b only); CI/package evidence bound to exact SHA. Keep raw logs, fresh AX tree, SHA receipts, case IDs/expected-actual results. Use isolated task-owned profiles/projects and no user data. No tests or installs in readiness.
