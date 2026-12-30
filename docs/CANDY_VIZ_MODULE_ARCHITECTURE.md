# CANDY Viz Module Architecture (M1)

Viz M1 turns the three corrected V1/V2 representations — Tubes, Bipartite
incidence, and Incidence Matrix (exact + zoom-aware density) — into
separate modules behind a versioned contract, with `Viz.jsx` as host.
Appearance, capabilities, wording, preview budgets (200 hyperedges /
1,000 vertices / 3,000 memberships), and interaction semantics are
preserved from V1/V2; M1 is an architectural layer, not a redesign. The
legacy Line Graph view is preserved (see "Line Graph" below).

## Trust model: no plugins

Representation modules are **trusted, in-tree source files** registered
statically in `src/visualization/representations/registry.js`. There is
deliberately **no** marketplace, remote loading, dynamic `import()`,
`eval`, or any other runtime plugin execution path. Adding, replacing, or
removing a representation is a reviewed source change plus one registry
entry. The host accepts an optional `representationRegistry` prop purely
as a trusted-code seam for tests (App never passes it).

## Architecture

```
                        App.jsx (unchanged props)
                               |
                               v
  +---------------------------------------------------------------+
  | Viz.jsx  (HOST)                                               |
  |  canvas lifecycle + backing store   render schedule (rAF)     |
  |  pan/zoom transform                 node-position state       |
  |  selection/search coordination      representation switching  |
  |  common controls (view/layout/      preview-budget            |
  |    show/search/color/size)          enforcement (200/1000/    |
  |  lifecycle invalidation +           3000 bounded projection)  |
  |    interaction cleanup              safe fallback on failure  |
  +------------------------------+----------------+---------------+
                                 |                |
              prepare(input)     |   draw(frame)  |  hitTest(hit)
              legend/caption/... |   intent       |  descriptors
                                 v                v
  +---------------------------------------------------------------+
  | registry.js  (trusted static registry, immutable)             |
  |   order 10  tubes.js      (default)                           |
  |   order 20  bipartite.js                                      |
  |   order 30  matrix.js                                         |
  | contracts.js (versioned contract + validation + negotiation)  |
  +------------------------------+----------------+---------------+
                                 |
                                 v
  previewGeometry.js  (narrow shared utilities: geometry, layout,
  encodings, hover-info builders; pure, input-non-mutating)
  + theme.js, utils/graphIdentifiers.js, previewRuntime.js
    (metadata), hypergraphLayout.js (force step, tubes only)
```

Modules never import each other. The only shared surfaces are
`previewGeometry.js` utilities, theme tokens, graph-identifier helpers,
and the narrow host services passed in the frame (below). A static import
scan in the M1 test enforces: no graph-authority, persistence, backend,
algorithm, chatbot, or App imports in module files; no dynamic execution;
no module-to-module imports outside `registry.js`.

### Ownership split

| Concern | Host (`Viz.jsx`) | Module |
|---|---|---|
| Canvas element, sizing, DPR backing store | owns | — |
| Render schedule (rAF scheduler) | owns | returns `keepAnimating` |
| Pan/zoom transform, wheel, reset | owns | reads `zoomScale` |
| Node positions (shared across views) | owns state | tubes requests force step on it |
| Preview budget (200/1,000/3,000) | enforces before modules see data | receives bounded projection only |
| Selection/search state, `onSelectionChange` | owns | reports intent descriptors |
| Representation switching, selector UI | owns (registry-driven) | declares id/label/order |
| Common controls (color/size encodings) | renders, capability-gated | declares capabilities |
| Module controls (ordering, co-membership) | renders generically, owns values | declares descriptors |
| Preparation, geometry, layout | — | owns (may cache) |
| Drawing | clears + transform only | owns |
| Hit testing + interaction semantics | applies descriptors | owns |
| Legend / caption / hint / notices | renders + common encoding legend | owns its items/text |
| Lifecycle invalidation, cleanup | triggers | `invalidate`/`dispose` |
| Failure fallback | owns | throws; never renders stale |

## Contract (version 1)

Defined and validated in `contracts.js`
(`REPRESENTATION_CONTRACT_VERSION = 1`,
`SUPPORTED_CONTRACT_VERSIONS = [1]`).

### Module descriptor

Required fields:

| Field | Type | Meaning |
|---|---|---|
| `id` | kebab-case string | unique in the registry |
| `label` | non-empty string | selector label |
| `contractVersion` | `1` | must be in `SUPPORTED_CONTRACT_VERSIONS` |
| `order` | finite number | deterministic selector order (ties by `id`) |
| `capabilities` | object of booleans | see capability keys below |
| `create` | `() => instance` | instance factory |

Optional fields: `default` (boolean; the available default wins),
`available` (boolean, default `true`; `false` = registered but not
offered), `unavailableReason` (string), `controls` (array, below),
`encodingNote`, `colorEncodingDisabledTitle`,
`sizeEncodingDisabledTitle` (strings explaining disabled common
encodings for this representation).

Unknown capability keys and malformed controls are rejected by
`validateRepresentationModule` (returns `{ ok, errors }`, never throws);
`createRepresentationRegistry` throws on a malformed module, a duplicate
`id`, or two modules declaring the same control id with conflicting
kind/default.

### Capabilities

Every key is boolean; omitted keys default to `false`.

| Key | Meaning |
|---|---|
| `exactIncidence` | draws exact displayed incidence |
| `ordering` | offers the shared ordering control |
| `vertexColorEncodings` | renders algorithm-result / degree vertex colors |
| `vertexSizeEncoding` | renders size-by-degree |
| `coMembershipOverlay` | can overlay derived co-membership lines |
| `forceLayout` | uses host spatial layout (force/circular/grid) + reheat |
| `nodeDragging` | vertices can be dragged |
| `traversalHighlight` | draws algorithm traversal highlight |
| `updatePreviewSemanticColors` | marks carry update-preview semantic colors |
| `legacyLineGraph` | can render the legacy Line Graph view (see below) |

**Capability negotiation:** effective capabilities =
module-declared ∩ host-supported (`negotiateCapabilities`, frozen, every
key present). The host drives layout/reheat enablement, color/size
encoding availability, co-membership overlay, and legend composition
from the negotiated set. The host contains **no per-representation
conditionals**: adding a renderer requires no new host branch.

### Controls

A module declares its own controls; the host renders them generically
and owns their values in one shared option namespace (`moduleOptions`,
seeded from control defaults — e.g. `ordering` is shared by Bipartite
and Matrix, `coMembership` belongs to Tubes):

```js
{ id, kind: "select" | "checkbox", label, ariaLabel?,
  options?: [{ value, label }],   // select only
  defaultValue,                    // must be an option value / boolean
  invalidatesInteraction?: boolean,// clear hover/tooltip/gesture on change
  placement?: "after-representation" | "after-encodings", // host render slot
  inactiveNote?: string,           // shown while another module is active
  inactiveNoteActiveSuffix?: string }
```

### Instance

`create()` returns an instance. Required methods: `prepare`, `draw`,
`hitTest`, `dispose`. Optional: `legend`, `caption`, `captionNotes`,
`hint`, `cornerLabel`, `emptySelectionHint`, `updatePreviewNotice`,
`invalidate`. `validateRepresentationInstance` type-checks all of them.

**`prepare(input) -> prepared`**
Input is a detached, bounded, effectively immutable display projection
(M1-R03): frozen hyperedge copies carrying only display fields
(`id`, frozen `vertices`, `time`, `weight` — no nested application
metadata), a frozen vertex list, and a frozen options copy. Modules
never receive mutable authoritative graph objects. The same applies to
every frame/context surface below: emphasis sets, algorithm-result
colors, degree values, traversal highlight, visual edges, theme, and
options are frozen copies or read-only map/set views
(`createReadOnlyMapView`/`createReadOnlySetView` in `contracts.js` —
a shallow `Object.freeze` does not stop `Map`/`Set` mutation, so views
expose accessors only, backed by private detached copies). Algorithm
colors, traversal data, and degree entries are bounded to the displayed
projection; degree *values* and legend endpoints remain exact
complete-graph values computed by the host. Host services validate
their arguments against the displayed projection and return primitives
or frozen copies. The one intentionally mutable surface is spatial
node *positions* (host-owned simulation state, separate from graph
data): the node map handed to modules is a detached copy, and
alpha/force diagnostics return through the draw result for host
validation. Interaction intents are validated by the host
(`validateInteractionIntent`) before selection/hover/drag/pan is
applied: only displayed ids may be referenced, and dragging requires
the `nodeDragging` capability. This is architectural isolation for
trusted in-tree modules, not a sandbox for untrusted code.

```js
{ hyperedges,   // bounded displayed hyperedges (host-enforced budget)
  vertices,     // displayed vertex ids
  width, height,// canvas CSS size
  zoomScale,    // exact pan/zoom scale (resolvability decisions)
  options,      // shared module-option values
  viewMode }    // "hypergraph" | "linegraph"
```

Returns a prepared object; `prepared.flags` may carry booleans the host
reacts to generically (currently `densityMode`, whose transitions
invalidate hover claims). `prepare` must be pure/idempotent for a given
input; internal caching keyed on input identity is allowed (Bipartite
and Matrix cache their layout; Matrix recomputes only density blocks on
zoom).

**`draw(frame) -> { keepAnimating?: boolean } | undefined`**
The host has already cleared the canvas and applied DPR + pan/zoom
transforms. Frame:

```js
{ ctx, width, height, prepared, input, emphasis, encodings, theme,
  services, simulation, zoomScale }
```

- `emphasis`: `{ highlightVertices, highlightHyperedges, anySelect,
  selectedVertexId, selectedHyperedgeId, hoverVertexId, hoverHyperedgeId,
  hoverCell, searchHitVertexId }` — host selection/search coordination.
- `encodings`: `{ colorMode, sizeByDegree, componentColors, degreeMap,
  minDegree, maxDegree, degreeEncodingsAvailable }` — already
  capability-negotiated (a module that does not render vertex encodings
  receives `colorMode: "identity"`, `sizeByDegree: false`).
- `services`: narrow host services — `hyperedgeColorFor(hyperedge,
  index?)`, `semanticFor(hyperedge)`, `radiusForNode(node)`,
  `partialFor(hyperedge)`, `identityPaletteSize`.
- `simulation`: frozen frame over host-owned spatial state
  `{ nodes, topology, alpha, dragId, layout, visualEdges,
  algoHighlight, forceDiagnostics }`. `nodes` is a detached map over
  the shared position records (positions are the narrow mutable spatial
  state); topology/visual edges/traversal are frozen bounded copies or
  read-only views. Only spatial representations use it; the tubes
  module steps the force simulation and reports the next
  `alpha`/`forceDiagnostics` in its draw result
  (`{ keepAnimating, alpha, forceDiagnostics }`) for the host to
  validate and apply.

**`hitTest(hitInput) -> hitDescriptor | null`**
`hitInput` is `{ phase: "down" | "hover", x, y, zoomScale, prepared,
input, emphasis, encodings, services, simulation }` with `x/y` in world
coordinates. The descriptor is interaction *intent*; the host applies it:

```js
{ kind: "vertex" | "hyperedge" | "cell" | "density" | "none",
  vertexId?, hyperedgeId?, cell?,
  selection: { type: "vertex" | "hyperedge", id, toggle } | null,
  clearSelection: boolean,
  startPan: boolean,
  dragVertexId?: id,
  hover: { vertexId, hyperedgeId, cell },
  info: { title, lines } | null | undefined }
```

`info: undefined` leaves the tooltip untouched (pointer-down);
`info: null` clears it (hover miss). This is how exact V2 semantics are
preserved declaratively — e.g. Matrix density click returns
`{ kind: "density", selection: null, clearSelection: false,
startPan: true }` (pan only, never selects or clears).

**Text surfaces** receive
`context = { prepared, options, viewMode, updateSemanticsPresent,
presentSemantics, traversalHighlightPresent }`:

- `legend(context) -> { items: [{kind:"text",text} |
  {kind:"swatch",color,text}], suppressIdentityLegend?,
  suppressSemanticLegend? }` — module items render first; the host adds
  the common identity/component/degree/semantic legend unless suppressed
  (Matrix density suppresses identity + semantic swatches).
- `caption(context) -> string`, `captionNotes(context) -> string[]`
  (host inserts the bounded-display note between caption and notes, then
  encoding notes — preserving V1/V2 caption order).
- `hint`, `cornerLabel`, `emptySelectionHint`,
  `updatePreviewNotice` -> strings (host appends sampled-view /
  line-graph-switch suffixes to the update notice).

### Lifecycle

- One instance per active module, **created and owned by a host
  effect** (M1-R01), never during render. React StrictMode
  (development, `src/main.jsx`) replays effects setup → cleanup →
  setup on the same mount: each setup creates a fresh instance and each
  cleanup disposes exactly the instance its setup created, so replay
  can never resurrect a disposed instance. Switching representation
  disposes the previous module's instance in cleanup before the next
  setup; unmount disposes the live instance. Render only reads the
  instance whose module id matches the active module, so no stale
  instance is prepared/drawn/hit-tested after a switch (`dispose` must
  be idempotent; built-in instances throw on use after dispose so
  lifecycle bugs fail loudly in tests rather than drawing stale
  geometry). Mounted StrictMode regression coverage (development
  React) covers initial render, switching, unmount/remount, graph
  replacement, and interaction, plus instance create/dispose
  accounting.
- The host calls `invalidate(reason)` on graph-version change and on
  same-version displayed-graph replacement (pending-preview toggle, batch
  preview, workspace restore), so no cached geometry crosses a graph
  boundary. Transient hover/tooltip/gesture state is host-cleared on
  graph-version, representation, ordering, view, preview-limit,
  canvas-size, density-mode, and graph-replacement transitions;
  intentional selection survives while its entity is still displayed.
- State/resource ownership: instances own only their caches (tube
  geometry, exact-view layouts). They hold no DOM, timers, listeners, or
  subscriptions; the host owns all of those.

### Failure behavior

- Malformed module/instance: rejected at registry construction /
  instance validation.
- `prepare`/`create` throws: the module is disabled for the session, an
  explicit alert names it, and the next safe representation is shown.
- `draw` throws: the host clears the canvas (stale pixels are never
  presented as current), draws an explicit unavailable message, disables
  the module, and falls back as above. The selector is synced to the
  representation actually shown.
- `hitTest` throws: module disabled, transient interaction cleared.
- Legend/caption/text throws: host fallback text; render never crashes.
- No available module: explicit "No visualization representation is
  available" alert plus cleared canvas message.
- Unknown/unavailable requested id: resolves to the safe default
  (Tubes, else first available in deterministic order).
- Failed representations are disabled in the selector (not selectable
  as functioning) and the checked radio always identifies the
  representation actually displayed.
- Line Graph failure/unavailability: see "Line Graph" below — explicit
  unavailable state, never an incompatible substitute.

### Version compatibility

`contractVersion` is checked against `SUPPORTED_CONTRACT_VERSIONS`.
A future incompatible contract increments the version; the host can
support several versions during migration by negotiating per module.
Within version 1, new optional descriptor fields, capability keys,
control fields, context fields, and frame fields may be added
(additive only); modules must ignore unknown input fields. Removing or
repurposing a field requires a new contract version.

## Registry

`createRepresentationRegistry(modules)` returns an immutable registry:
`list()` (available, deterministic order), `listAll()`, `get(id)`,
`has(id)`, `isAvailable(id)`, `defaultModule()`, `resolve(requestedId)`,
`controls()`, `register(module)` and `without(id)` (both return a *new*
registry). `resolveActiveRepresentation(registry, requestedId,
failedIds)` adds runtime-failure exclusion.
`resolveCompatibleRepresentation(registry, capability, failedIds)` and
`resolveLegacyLineGraphRepresentation(registry, failedIds)` resolve
only among modules declaring the required capability, returning `null`
when none is compatible. Built-ins:
`BUILTIN_REPRESENTATIONS = [tubes, bipartite, matrix]`,
`defaultRepresentationRegistry`.

## Line Graph

Line Graph is a legacy App-level view, not a representation module. The
host renders it in `viewMode: "linegraph"` with a module declaring the
**`legacyLineGraph` capability** (built-in: Tubes only): tubes are
skipped, derived co-membership visual edges and vertex dots are drawn,
exactly as pre-M1. Resolution is capability-driven
(`resolveLegacyLineGraphRepresentation`), so removing, replacing, or
disabling the ordinary default representation cannot silently change
Line Graph semantics. If no compatible renderer exists — or every
compatible renderer has failed — the host shows an explicit
"Line Graph representation unavailable" state with a cleared canvas;
it never renders a Bipartite/Matrix incidence view mislabelled as
Line Graph, and it never silently modifies App-level view state. A
compatible replacement module (declaring `legacyLineGraph`) is selected
automatically; create/prepare/draw/hit-test failures fall back to the
next compatible module or to the explicit unavailable state.

## Developer guide

### Add a representation

1. Create `src/visualization/representations/<id>.js` exporting a frozen
   descriptor (see the contract above). Import only shared utilities
   (`previewGeometry.js`, theme, graph-identifier helpers) — never
   another representation, never authority/persistence/backend code.
2. Implement `create()` with `prepare`/`draw`/`hitTest`/`dispose` plus
   the text surfaces you need. Do not mutate inputs; report interaction
   as intent descriptors; make `dispose` idempotent.
3. Add one import + entry in `registry.js` (`BUILTIN_REPRESENTATIONS`)
   with a unique `id` and `order`.
4. Add tests: contract validation is automatic; add prepare/draw/hit
   fixtures and a DOM selector check. No host changes should be needed —
   if they are, that is a contract change (bump the version discussion
   first).

### Replace a representation

Swap the module file (same `id`, compatible contract) or, in tests,
`registry.without(id).register(replacement)`. The M1 test replaces
Matrix with a compatible test module under the same id.

### Disable a representation

Set `available: false` (with `unavailableReason`) in its descriptor, or
derive `registry.without(id)`. Selector, controls, and legend entries
disappear; other modules are unaffected (tested for Matrix and
Bipartite). Disabling/removing the only `legacyLineGraph`-compatible
module makes the legacy Line Graph view explicitly unavailable (see
"Line Graph"); declare the capability on a replacement to keep it.

### Remove a representation

Delete its file and registry entry. Nothing else references it: the
host is registry-driven and modules do not import each other (tested by
removal registries and the static import scan).

## Complexity (actual, bounded preview)

All bounds are over the host-enforced preview projection
(<= 200 hyperedges, <= 1,000 vertices, <= 3,000 displayed incidences
`I`); no performance guarantee beyond these operation counts is claimed.

- Matrix cell-coordinate lookup (`hitMatrixCell`): **O(1)** arithmetic
  plus O(1) average member-set lookup. This is not the full hover
  operation.
- Matrix exact-mode hover: O(1) cell lookup + linear scan over the
  bounded displayed hyperedges (<= 200) for record/partial metadata.
- Matrix density-mode hover: O(1) cell lookup + **O(B) scan** of the
  memoized density-block array (B = occupied blocks, B <= I) to find
  the hovered block, then O(1) aggregate reporting. Aggregation itself
  is O(I) average + O(B log B) block sort, memoized per layout/zoom and
  not recomputed per hover.
- Bipartite hit test: O(V + H) linear scan over displayed nodes.
- Tubes hit test: O(H) tube-distance checks over displayed hyperedges
  (geometry cached per position grid).
- Exact-view layout preparation: O(V + H + I) average, plus
  O(V log V + H log H) when name/degree ordering sorts.

## Corrective revision notes (M1-R01–R05)

Independent review of the first M1 handoff required five corrections,
implemented as a separately identifiable corrective patch after the
original four-patch sequence, inside the same nine-path M1 boundary:
R01 effect-owned instance lifecycle (StrictMode-safe); R02
`legacyLineGraph` capability resolution; R03 detached read-only module
inputs + intent validation; R04 mode-dependent matrix density
selection instructions (an inherited limitation of the preserved
V2-only fallback, resolved in the corrected M1 candidate); R05
complete 16-path source inventory, controlled identical-input visual
equivalence evidence, and the complexity distinctions above.

## Trade-offs (honest)

- **Indirection cost.** A frame/context object per draw and descriptor
  objects per hit are negligible against canvas work at the bounded
  preview size, but the code is more abstract than the pre-M1 monolith:
  tracing one pixel now crosses host → module → shared geometry.
- **Prepare in render.** `prepare` runs inside a React memo so legend/
  caption can use prepared flags (matrix density) during render. The
  contract therefore requires prepare to be pure/idempotent; a module
  needing async preparation does not fit version 1. Instance
  *creation*, by contrast, is effect-owned (M1-R01), so the first paint
  after mount/switch may clear the canvas for one frame before the
  effect-created instance prepares and draws.
- **Shared option namespace.** Control values are keyed by control id
  across modules (`ordering` shared). This preserves V2 behaviour
  (ordering persists across Bipartite↔Matrix) but means control ids are
  a shared namespace — the registry rejects conflicting definitions.
- **Node positions stay host-owned**, including the force-simulation
  state container, because positions are shared across representations
  and Line Graph. The tubes module owns the force *step*; a future
  spatial module would share the same state rather than owning its own.
- **Text surfaces are strings**, not rich nodes, to keep the contract
  serializable and testable; legend items are text/swatch only.
- **Failure disabling is session-scoped** and not persisted; a reload
  retries the module. That is deliberate: failures are treated as bugs
  to fix, not user preferences.
- **No sandboxing.** Modules are trusted code with full JS access; the
  authority isolation above is architectural (imports, detached
  read-only inputs, validated intent descriptors) and test-enforced,
  not a security boundary. That is why runtime plugin loading is
  excluded by design.
