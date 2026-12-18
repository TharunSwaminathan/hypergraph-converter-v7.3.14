# Scope 8F readiness audit

## Connected Components source feasibility

The existing schema and production algorithm already carry all required direct fields. `src/algorithms/connectedComponents.js:15-44` returns algorithm "connected_components", components, vertexToComponent and count. Each component has id, vertices, size and color. The traversal covers vertices in the hyperedge membership index via co-membership connectivity (the undirected 2-section); a singleton hyperedge contributes a singleton component. Empty hyperedges contribute no members. An empty input to the pure function returns count 0, empty arrays/map. Existing useAlgorithms guard at lines 75-90 prevents ordinary Run on an empty hyperedge array, so qualify saved/imported/injected valid zero separately from actual native user runs. `src/graph/incidenceIndex.js:9-12,53-59` only gathers vertices actually present in memberships; do not claim isolated vertices absent from all edges. Disconnected graph with singleton memberships is valid. No explicit temporal trajectory, weight sensitivity, native CUDA semantics, or recomputation is inferred.

| Field | Classification | Proposed decision |
|---|---|---|
| Component count | Recorded safe nonnegative integer | Show count, including zero. Must equal array length. |
| Component sizes | Each size recorded | Independently list first 12 sizes in saved array order, with explicit "X more recorded components" if omitted. No implied ordinal correspondence between sides. Empty shows no recorded components. |
| Vertex count | Derived from sum of component sizes or mapping length; not top-level recorded | Defer; consistency guard can inspect within-record memberships. |
| Largest/smallest | Derived extrema over saved sizes | Defer pending approval; undefined when no components. Sorting by size in live producer does not justify assuming imported array order. |
| Completion time, local record ID, provenance, preview | Recorded | Keep exact time/ID, Local or Imported / unverified, Yes/No preview; display graph type as recorded metadata. |
| Recorded input digest | Comparison of two recorded values | Match/Differ/Unavailable unchanged. |
| Pairwise deltas, component matches, split/merge lineage | Require independent scientific contract or recomputation | Deferred. |

### Scientific interpretation

Sizes are counts of vertices in the recorded components of that run. IDs are assigned from discovery order, rewritten after descending size sort, with ties dependent on traversal/first-seen order. Colors are reassigned using palette modulo length; repeated colors possible within a result. Equal IDs/colors are not equivalence. Do not render color styles or membership-level identifiers. Separate lists may contain equal sizes without representing corresponding components. A graph with changed topology can retain the same count or sizes. Input digest is stable serialization of captured hyperedges (schema lines 62-65, 144), not a canonical topology equivalence proof. Order, metadata, weights and other input bytes can change a digest without changing connectivity. Both Hypergraph and DynamicHypergraph are admitted (schema 77); algorithm receives an array and does not read graphType, so both use same snapshot semantics. Compare separate labelled snapshots with explicit graph types and preview status, without interpreting temporal change or conflating different input graphs. Recommend allowing both graph types in the same family, subject to approval.

### Structural consistency limitation

`analysisHistorySchema.js:87-93` validates safe integer count, array length, uniqueness of map keys, mapped component index range, component field shape, numeric IDs and sizes equal to vertices length. It does not enforce unique contiguous IDs, positive sizes for nonempty components, global unique membership, complete mapping or that mapped vertices agree with component ID. A sealed/imported payload can therefore be structurally admitted yet inconsistent as a component summary. This is a static inference, not a reproduced storage exploit or current 8E defect. Recommend a bounded, pure per-record check in the CC presentation path: require count equals length, distinct valid ids consistent with map range, positive safe sizes matching vertex-array lengths, unique members, exact map coverage and map-to-component consistency. Zero count requires empty map and array. Use linear Set/Map traversal on supplied validated bounded objects, no graph rebuild, no joins across records. Incoherent records remain inspectable under existing qualification policy but are ineligible for CC comparison; no store/schema migration or repair. The guard checks internal shape and consistency, never proves actual connectivity or authenticates imported data. Inject sealed incoherent cases and prove current schema admission where appropriate later; no tests executed now.

## Decision

Recommend Connected Components alone, with a single family chooser and exactly one pair. See compatibility matrix JSON for all five additional CPU families. Degree comparison remains the default with full existing behavior. The small presentation/test/doc boundary is sufficient without touching persistence, coordinator, algorithms, graph, app, Assistant, model or native Runtime. If independent review requires full storage-schema hardening or a derived graph metric, expand only via separate contract review.

Potential implementation risks and mitigation are recorded in gap register and threat model. No current Critical/High/Medium product finding was established in this source-only readiness investigation; prospective risks must be closed in later qualification. Nine previously recorded dev-only entries remain open separately.
