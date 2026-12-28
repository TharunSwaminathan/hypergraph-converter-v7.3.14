# Scope 8G - retained Breadth-First Search history comparison

## What the comparison shows

Analysis history offers a native comparison algorithm group with Degree Distribution (the default), Connected Components and Breadth-First Search. Choose one family and two distinct eligible results in the active project and current history filters using Result A and Result B. Comparison is a descriptive view of retained historical observations. It also works with history-only imported results when no current graph is loaded.

For BFS, each side shows:

- Recorded start vertex, reached membership vertex count and total membership vertex count.
- An independent labelled ordered list of the first 12 recorded visits, in saved visit order, with each visit's own recorded distance. A zero distance is shown as zero. Above 12 visits the exact omitted count is shown. At 12 or fewer no omission marker is shown.
- Recorded completion timestamp, full local record UUID, recorded graph type, Local or Imported / unverified origin, and preview input Yes/No.
- Recorded input digest status Match, Differ or Unavailable. Match and Differ require two valid lowercase SHA-256 values. Missing or invalid safely bounded digest stimuli give Unavailable. Matching recorded input describes recorded input identity only.

Different start vertices may be compared. Each side describes its own membership snapshot and origin. Textual labels, visit positions, discovery relationship or equal recorded input digests cannot establish correspondence, authenticity, topology or current graph equivalence. The two lists are independently labelled and have no aligned cross-result per-vertex rows.

## Scientific meaning and retained representation

The CPU BFS producer computes undirected, unweighted traversal of vertices connected by common hyperedge membership, using an incidence neighbor provider. The recorded integer distances count unit co-membership hops from that result's recorded root. Total is the distinct membership vertex count, including membership vertices in disconnected components. It excludes vertices absent from all hyperedge memberships. A singleton root at distance zero is valid, and total may exceed reached. Hypergraph and DynamicHypergraph use the same CPU membership-snapshot traversal, with their recorded graph-type labels shown separately. Preview input metadata is retained.

The schema-v1 CPU_OUTCOME BFS payload stores exactly:

- algorithm and startVertex;
- visitOrder (saved list of reached vertex labels);
- distances (serialized Map as {mapEntries: [[vertex, distance], ...]});
- edgesUsed (recorded discovery edges with from and to);
- reached and total.

The persistence payload does not include the live animation steps, an independent full vertex set, unreachable vertex labels, separate predecessor Map, weighted paths or temporal update analysis. The comparison checks the discovery relationship for internal coherence; it does not render discovery edges or infer unavailable graph data.

## Comparison eligibility and internal coherence

Comparison uses the active project, ready status, canonical record list and currently visible rows supplied by the existing history panel. The full local record UUID and SHA identity, matching owner and selected family must agree between canonical record and visible row. Any ambiguous valid UUID in either supplied collection (including duplicates in other families or belonging to another project, irrespective of digest validity) disqualifies that identity. Strict BFS identity enumeration uses own data descriptors and fixed-length canonical UUID/SHA-256 preflight before map insertion or digest equality. Actual descriptor-reflection exceptions during identity enumeration fail the entire BFS selection closed, whereas ordinary missing or malformed IDs remain ineligible; accessors are never invoked. The result body, timestamp, origin and input metadata come from the canonical record only.

A BFS result must satisfy the schema-v1 completed CPU_ALGORITHM/CPU_OUTCOME metadata contract: exact algorithm and label, CPU backend with null runtime/device/compiler metadata, valid existing UUIDs, revision, timestamps, input shape and provenance (including imported source metadata), payload schema and expected keys, SHA syntax, nonblank recorded root string subject to existing 512 UTF-16-code-unit parameter text rule, matching parameter and payload start and null target. Imported records remain unverified. Comparison does not rehash or reseal stored data. Persistence validates hashes and owner separately. Comparison-layer handling of a safely bounded missing or invalid input digest preserves Unavailable semantics without changing storage admission.

The BFS-only guard requires positive reached equal to the dense unique nonblank recorded visit list length, safe total >= reached, and root as its first exact vertex string. Total is not capped by reachable list size. Neither trimming for identity nor coercion, case folding or Unicode normalization is applied. Map entries are exact dense pairs with unique string keys covering precisely the visited set, finite safe integer distances from zero through reached minus one, only the root at zero and nondecreasing distances in visit order.

Discovery edges must be a dense array of exact from/to fields, one incoming edge per nonroot, exactly reached minus one in total, with both endpoints in the visited set. No self-edge or incoming root edge. The parent must appear earlier in visit order at one smaller recorded distance.

The FIFO refinement checks parent visit indices in the original ordered list of nonroot visits. These parent indices must be nondecreasing. For A, B, C, E, D at distances 0,1,1,2,2 with parents of B and C from A, E from C and D from B, the parent indices 0,0,2,1 violate FIFO. That record is comparison-ineligible even when correctly resealed and admitted by the shared traversal schema. A/B/C/D/E with parent indices 0,0,1,2 is coherent. The check uses within-record Maps and the stored order of visits. Distance-map and discovery-edge array serialization order do not determine eligibility. Sibling ordering need not be alphabetical.

The guard establishes bounded internal consistency of recorded data. It does not prove original connectivity, actual algorithm execution, authorship or correctness of computed shortest paths. The authored R03 fixture uses the existing record/completion/envelope sealing and actual envelope/ledger validator, ordinary mounted inspector, actual project-store append/read, standalone export/decode/stage/import and project rebase through the existing isolated transactional IndexedDB fixture. It asserts that the resealed FIFO contradiction remains inspectable and portable but comparison-ineligible before and after import, while its retained payload and original source remain unchanged. These assertions are authored and await Phase E execution. Empty/absent-root or malformed/inconsistent historical records are excluded from BFS comparison and remain unchanged and inspectable through ordinary history. A pure producer call with an absent root can return empty; the ordinary UI requires an available start before Run.

## Deterministic identifier display

Raw vertex strings remain exact for validation and identity. Each displayed identifier is literal React text in an isolated LTR bdi element, enclosed by ASCII double quotes. ASCII backslash, double quote and single quote are escaped; Unicode White_Space, Cc, Bidi_Control, Default_Ignorable_Code_Point and isolated UTF-16 surrogates are represented with uppercase Unicode escapes. BMP values use four hex digits after \u, supplementary values requiring escaping use exactly six uppercase hex digits inside \u{...}. Other valid scalars are literal. No normalization is performed.

Examples (literal displayed representations):

| Source | Display |
|---|---|
| A, U+0020 SPACE, B | `"A\u0020B"` |
| A, U+0009 TAB, B (visit only if admitted) | `"A\u0009B"` |
| a, U+005C REVERSE SOLIDUS, b | `"a\\b"` |
| a, ASCII double quote, b, ASCII apostrophe | `"a\"b\'"` |
| A, U+202E Bidi control, B | `"A\u202EB"` |
| A, U+200D zero-width joiner, B | `"A\u200DB"` |
| A, U+E0100 variation selector, B | `"A\u{0E0100}B"` |
| Isolated U+D800 code unit | `"\uD800"` |
| Literal characters backslash, u, 0, 0, 2, 0 | `"\\u0020"` |

The full root is presented without truncation. Its existing length admission bounds the escaped text representation to at most 3074 code points including delimiters. Each visit label's encoded representation is bounded at 160 Unicode code points including delimiters and any abbreviation suffix. When full encoded length exceeds 160, reserve both quotes and the exact 14-code-point suffix " [abbreviated]". Render the longest initial whole-token prefix fitting 144 code points, then closing quote and suffix. An encoded escape token or valid surrogate pair is never split. 158 ordinary characters fit with delimiters and no marker; 159 require the bounded prefix and marker. The first list item is subject to the visit bound even when it is the full recorded root. A long visit's unbounded original text is not duplicated in title, aria-label, hidden content or alternate attributes. Full data remains in the ordinary historical inspector. Displayed labels never replace underlying identity keys.

## Defensive bounds and controls

The descriptor-first bounded record inspection uses the existing 24-retained-record, 256 KiB record, depth 20, 30,000 record nodes, 10,000 array entries and 60,000 string-code-unit limits. The eligible collection is bounded to 2 MiB and 50,000 nodes. The tighter capture normalization limits are not substituted. For BFS, validated own data is copied to a local plain-data snapshot for rendering so the caller's nested fields are not evaluated later. Sparse arrays, unexpected keys, unsupported prototypes, nonfinite numbers, unsafe properties, cycles, accessors and failing reflection are rejected. Reflection on arbitrary JavaScript Proxy objects may execute traps; controlled malformed props are distinct from persisted plain records.

The visit, distance and discovery checks are bounded linear per-record Map relationships. The comparison renders only the first twelve entries, and the identifier renderer stops after determining an escaped label would exceed its display bound. No network, storage, runtime/model or graph access is required. The existing Degree Distribution predicate is unchanged and the Connected Components G05 guard and display remain qualified.

## Lifecycle, accessibility and authority

The selection is transient and owner-specific. The family defaults to Degree Distribution on mount, reload and owner change. When owner, selected family, readiness or active eligible UUID/SHA tuple set changes, both choices clear in the same render before the prior table can commit. A return to the old family or a widened filter does not restore old choices. Equivalent filters/reordering or inactive-family/ineligible changes preserve valid selections unless eligibility/ambiguity changes. Clear comparison clears just the pair.

The existing named region, fieldset/legend, three labelled native radios, status feedback, Result A/B selects, Clear, semantic headers and independent ordered lists provide a logical keyboard structure. Identifiers are isolated and wrap in the existing fixed-width comparison table. The existing parent focus recovery and confirmation-dialog focus behavior remain. Native Chrome accessibility tree, actual keyboard behavior, narrow width, nonblank 200% zoom screenshot and overflow geometry will require real qualification.

The comparison consumes only projectId, status, records and visibleRows. It has no action props, storage reads/writes, network/bridge calls, algorithm, Runtime/CUDA, graph or parser execution, Assistant/Ollama, confirmation or mutation authority. Current-input guarded rerun and explicit review/delete/clear remain separate. A stale last-ready supplied snapshot can remain visible with the existing stale warning; a later actual changed or nonready supplied snapshot clears the pair. Comparison does not poll or grant authority.

## Scope and current status

Excluded: DFS, shortest path, K-Core and additional algorithms, cross-snapshot vertex joins, unreachable counts or labels, ratios, histograms, max/mean distance, numeric differences, rankings, predecessor display, graph reconstruction, animation, persistent selections, comparison export, changes to history schema or portability, CUDA/Runtime, Assistant/model architecture, dependency upgrades, general Visualization V1 changes.

The source and tests are Phase D implementation only. Amendment A01 authorizes the three explicit family/cardinality assertion changes in the existing Scope 8F test (119, 370, 436) and no other changes to that test. The original Scope 8E regression test and qualified behavior remain preserved. The separate external Amendment A01 evidence records the exact identities and protected 1,450-entry baseline subset. Original readiness/freeze evidence remains immutable.

The authored Scope 8G test covers real producer-record shapes, resealed schema and envelope admission distinctions, FIFO inspection and standalone portability, fixed-format identity preflight and fail-closed descriptor reflection, per-record consistency, identifiers and resource bounds, native control markup in mounted StrictMode, lifecycle, prior-family controls and controlled authority-isolation instrumentation. The expected full runner membership is 319 files, subject to fresh discovery in Phase E. No test case has been executed or declared PASS in Phase D. Genuine native Chrome/IndexedDB, actual two-tab and qwen3:8b continuity, complete source/Git-free qualification, audits, scoped security review, exact candidate CI, commit-bound package and promotion all require separate authorization. All Q01-Q14 remain NOT EXECUTED. Automated security seal NOT RUN / NOT CLAIMED. Live CUDA NOT REQUIRED / NOT CLAIMED.
