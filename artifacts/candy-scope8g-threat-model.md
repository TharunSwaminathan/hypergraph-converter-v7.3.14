# Scope 8G prospective threat model — retained BFS comparison

Baseline 46fc6fa058488120556de580e9c52311f89466a6 / tree 31608528f0ecd3fc481e6b044948b8d58368a4d2. This is source-based readiness analysis. Proposed defenses are qualification obligations. No vulnerability scan or feature test was executed, and no new scoped production findings disposition is asserted.

## Assets and trust boundaries

- Project ownership, local result UUID and record SHA, canonical history payload, original provenance, retained history ledger, source/graph/workspace revisions and durable model/memory state.
- Current action authority is external to comparison. Existing caller provides only projectId, status, records, visibleRows. There is no permitted capability to run BFS, mutate data, load the current graph, call an external endpoint, or access Assistant/model state.
- Input path includes normal CPU completion, validated IndexedDB read, standalone import and workspace import. History hashes establish integrity and owner identity inside the existing data boundary. They do not authenticate an import producer or verify the original computation. Correctly re-sealed malicious payloads can be integrity-valid.
- The ordinary parent, existing comparison and schema perform distinct checks. The future BFS-only bounded defensive eligibility guard supplements existing validation without making admitted records unreadable or changing storage.
- Treat controlled props injection and native imported JSON as separate evidence classes. No claim that arbitrary JavaScript proxies are valid persisted data. Hostile proxies can trigger reflection traps, so catch failure and never treat their results as trusted. Qualification should use true plain data for production paths and label controlled malformed props.

## Threat / control / qualification mapping

| Threat | Existing boundary and residual risk | Proposed Scope 8G control | Gate |
|---|---|---|---|
| T01 Cross-project substitution | Record owner and visible owner enforced, row body may be untrusted | Use canonical active-project record only, matching exact ID/SHA, reject foreign and duplicated ID | Q01/Q11 |
| T02 Duplicate ID in canonical or filtered rows | Existing duplicate map disqualifies ambiguous identity across families | Preserve same ambiguity rule for all families, including an otherwise inactive duplicate | Q01/Q02 |
| T03 Same-ID replacement / stale state replay | Current tuple reset uses context before commit | Reset both choices for add/remove/replace or non-ready, no later resurrection, preserve stable equivalent filter/reorder | Q02/Q05 |
| T04 Forged CPU family, backend, label or version | Storage rejects unknown schema and wrong CPU contract | BFS-only exact shape, valid owner metadata and algorithm match, no DFS/shortest/CUDA admission | Q01/Q11 |
| T05 Malformed or mismatching start and target | Native start selected from current vertices; existing storage only basic text/equality | Nonblank exact start string max 512 by existing parameter rule, correct target null, root first/zero | Q03/Q11 |
| T06 Duplicate or malformed visits | Upstream strings/count, not unique membership | Dense plain list, canonical nonblank strings, uniqueness and positive count | Q03 |
| T07 Invalid/missing/conflicting distances | Shared traversal validator accepts positive fractions and Infinity sentinel, only unique keys | Exact unique key coverage of recorded visited set, finite safe integer 0..reached-1, root only zero, nondecreasing level order | Q03/Q11 |
| T08 Forged predecessor/discovery relationship | edgesUsed shape only, no tree check | One child per non-root, exact cardinality, both endpoints in set, no self/root child, earlier parent at one smaller level. No graph reconstruction | Q03 |
| T09 Empty/absent root mistaken for completed traversal | Pure missing-root can return empty, UI requires valid root | Proposed zero-reached exclusion and no invented result. Preserve inspection, distinguish synthetic valid shape from native operation | Q03/Q04 |
| T10 Oversized/cyclic/exotic/accessor data | Capture/read bounds and CC descriptor guard | BFS reuses safe retained bounds, check own data before access, dense lists no unsafe keys/cycles; linear work; controlled fail closed | Q03/Q11 |
| T11 Budget amplification across results | Retained 24/2 MiB/project and 50k envelope nodes | Match existing CC eligible subset policy, no repeated graph traversal or cross-record joins, first 12 presentation | Q03/Q07 |
| T12 Credential-like or misleading record strings | Existing storage sensitivity screening and React text rendering | Never introduce credentials, HTML, URLs, markup styles or evaluator. Literal-safe text display with bounded preview/explicit escaping and isolation for misleading Unicode controls. No actual user data in tests | Q03/Q07/Q11 |
| T13 Long identifier layout/AT burden | Existing wrapping styles and CSS table, 60k stored string bound | Propose bounded per-visit label preview and explicit abbreviation, preserve full start and exact local record ID, independent labelled list with omission; manual AX/zoom verification | Q07 |
| T14 Imported origin spoof | Rebase marks IMPORTED, reseals source metadata | Imported / unverified visible; no origin upgrade. Structural guard tests correctly resealed hostile fixtures and ordinary inspection unchanged | Q04/Q11 |
| T15 Misleading scientific interpretation | Equal text/digest doesn't establish authentic execution or correspondence | Label independent origins/graph types/preview. State distance unit and scope. No numeric differences, rank, cross-record join, temporal/graph equivalence or authenticity inference | Q03/Q11 |
| T16 Stale native snapshot and mutation reuse | Cross-tab owner warning may coexist with last ready snapshot. CAS separates destructive review | Keep warning and last snapshot semantics, no silent fresh authority or poll, invalidate on non-ready/changed snapshot, prove stale save/delete reject | Q05/Q06 |
| T17 Destructive review bypass | Exact owner, revision, record SHA and single-use review | Preserve inspector, review and confirmation callbacks. No comparison access to them, no clearing history via clear-comparison | Q06/Q11 |
| T18 Rerun or execution bypass | Existing rerun validates current digest/start and native availability | No algorithm imports/capability props. Selecting historical results must never invoke CPU, CUDA, parser, Apply or graph replacement | Q06/Q11 |
| T19 Persistent selection and graph/source mutation | Existing pair in React state only | Never serialize selection, set graph/source/workspace/memory/settings fields, add read/write or projection behavior | Q02/Q06 |
| T20 Network/model leakage | Comparison has no model/network data path | Instrument native storage/network/model/execution, actual qwen3:8b explicit request and delayed real response to prove selection does not enter model context, reconnect OFF durable | Q06/Q08 |
| T21 Keyboard and focus loss or confirmation interference | Parent focus tracking and guard against open dialog | Three native radios in labelled group, semantic table, accessible nonignored status child of named region, logical order and parent fallback, preserve dialog focus | Q07 |
| T22 Degree or CC regression | Existing exact Degree predicate and CC G05 guard | Freeze existing test blobs, re-run full original gates including zero CC outcomes, stored list order and omission. Avoid generalized changes that broaden or narrow existing families | Q01–Q11 |
| T23 Packaging or native scope creep | Package producer/verifier and protected source entries already qualified | No added path beyond proposed four. Existing portable/Runtime/CUDA policy untouched. Future committed archive binding and Git-free testing | Q09/Q10/Q13 |
| T24 Dependency advisories | Phase H recorded nine dev-only advisories; zero production | Preserve open dev findings in separate maintenance scope. Future fresh production/full audits and installed production tree classification | Q09/Q10/Q11 |
| T25 Qualification provenance/history | Prior Phase H/I-J and failed historical evidence immutable | Verify exact SHA, CI merge tree equality and commit-bound archive; additive receipts, separate promotion authorization | Q12–Q14 |

The source-established storage-validation omissions in T05–T11 require comparison-specific evidence before qualification. They do not establish a current exploitable Scope 8G feature because the feature does not exist. Existing protection status and proposed controls are enumerated in candy-scope8g-gap-register.json.

## Security acceptance later

Manual source and call-path review of exact candidate, fresh adversarial mounted and sealed fixtures, actual native observations and separate actual-model evidence. Zero unresolved scoped production Critical, High or Medium required. Distinguish malformed JSON rejected by storage, coherently sealed data admitted by storage but rejected by comparison, and controlled presentation injection. Preserve raw failures. No service start or model reconfiguration during readiness. Automated security seal NOT RUN / NOT CLAIMED. Live CUDA NOT REQUIRED / NOT CLAIMED.
