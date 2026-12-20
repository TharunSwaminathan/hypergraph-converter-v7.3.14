# CANDY Scope 8G current state

## Verified identities

| Item | Identity |
|---|---|
| Repository | TharunSwaminathan/hypergraph-converter-v7.3.14 |
| Qualified main and origin/main | 46fc6fa058488120556de580e9c52311f89466a6 |
| Qualified tree | 31608528f0ecd3fc481e6b044948b8d58368a4d2 |
| Direct parent | 06cc7e1104bc743cb15877c19315a7c21e133a09 |
| Original main before synchronization | 6d8e73db142eec249aa9a1cbabc70ffb11be30d0 |
| Original main after synchronization | 46fc6fa058488120556de580e9c52311f89466a6 |
| Scope 8F tag | candy-integration-scope8f-connected-components-comparison-qualified |
| Annotated tag object | ccdde86bfc281a674c251d729726fe215626d6e3 |
| Tag target | 46fc6fa058488120556de580e9c52311f89466a6 |
| PR #23 | Closed, merged at exact candidate |
| Detached Scope 8G readiness HEAD | 46fc6fa058488120556de580e9c52311f89466a6 |
| Readiness source tree | 1,453 entries, exact candidate tree |
| Frozen previous remote refs | 83, SHA-256 56fc8ccced289e8cbfce8e21bed77dad5458827acac3e56e84dee08c0a04df9a |
| Existing local qualification/history tags | 47 |

The selected remote patterns and exact lines are recorded with original and updated local worktree identities in candy-scope8g-protected-history.json. The original local main is now synchronized, while earlier worktrees are intact. The 1,449 Scope 8F protected entries and 1,451 proposed Scope 8G protected entries are different boundaries. Scope 8B failed candidate 2d5ae411dfe3dcff73dde18ab0197d22b8cf2fe6 remains permanently NON-PASS.

## Product state

Scope 8F contains an existing retained history comparison component with two native radio choices. Degree Distribution is default and retains recorded count/min/max/avg incidence degree. Connected Components validates bounded partition/map coherence, shows recorded count and first 12 original saved sizes, explicitly identifies omitted components, graph type and provenance. Both share owner/visibility/ID+SHA filtering, transient selection, same-render invalidation and recorded digest semantics. The isolated comparison has four data-only props and no mutation callbacks. See src/components/AnalysisHistoryComparison.jsx:6–8,30–138,141–195,198–247,251–324 and src/components/AnalysisHistoryPanel.jsx:129.

BFS already exists as a CPU algorithm (registry.js:22–29); it is already supported in archived analysis history, separate inspection, export/import and restoration. It is currently outside comparison family choices. No schema migration is required to expose internally coherent retained BFS records. Other families remain outside the comparison. The prospective code path is presentation-only.

### Actual retained BFS

| Field | Retained meaning |
|---|---|
| data.startVertex / parameters.startVertex | Recorded root string; equality checked upstream |
| data.visitOrder | Ordered vertex labels reached by the run |
| data.distances.mapEntries | Serialized map of labels to recorded unit-step distance |
| data.edgesUsed | Discovery edges expressed as ordered from/to objects |
| data.reached / data.total | Count reached and total distinct vertices in input memberships |
| input.graphType, preview, contentSha256 | Recorded snapshot metadata and digest |
| completedAt, recordId, sha256, provenance | History identity and origin metadata |

The CPU payload deliberately excludes steps, and the retained data does not include an explicit unreachable list or named predecessor map. An independent root's labels, ordering and distance values cannot establish cross-snapshot vertex identity.

## Regression baseline (discovery only)

The actual runner scripts/run-node-tests.mjs:1–12 calls readdir('tests'), filters suffix .test.mjs, sorts by localeCompare and optionally filters --match. Read-only discovery with the same filter/sort found **318** baseline test files. Ordered LF path list SHA-256 13ca956b34a972482a01b3f6e976568fa93de5f491580bf10c8b5247591b3f61. Scope counts 7A/7B/7C/7D/7E = 4/3/3/3/4, 8A/8B/8C/8D/8E/8F = 3/4/3/1/1/1. Expected one new Scope 8G file would yield 319, but discover again at qualification. Existing tests were read, not executed during readiness.

## Known development-maintenance obligation

Phase H production audit recorded zero vulnerabilities, scoped unresolved Critical/High/Medium 0/0/0 and nine existing development-only advisories. These are historical verified results, not a fresh audit. The advisory set: Critical cross-spawn and vite, High happy-dom, ws and zod, Moderate @eslint/config-array, eslint, minimatch and semver. The earlier qualification independently classified all nine outside the installed production tree. Record separately authorized dependency-maintenance scope with its own threat review, frozen path/dependency boundary and full qualification. No package.json or lockfile changes.

Automated security seal NOT RUN / NOT CLAIMED. Live CUDA NOT REQUIRED / NOT CLAIMED. All Scope 8G Q01–Q14 gates are proposed / NOT EXECUTED.
