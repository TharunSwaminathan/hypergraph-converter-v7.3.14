# CANDY Visualization V2 — exact incidence representations

Status: accepted parked candidate (2026-12-22), reconciled in a disposable
isolated copy onto the Scope 8G qualified baseline with Viz V1 beneath it
(2026-12-29, Layer 2), including residual corrections V2-R01–R04 below as a
separately identifiable patch inside the same 4-path boundary. No
authoritative repository changes, no integration or promotion; those still
require separate authorization and independent review.

## Objective
Add two exact-membership representations inside the existing Hypergraph view —
bipartite incidence and incidence matrix — complementing the V1 tube glyph,
which groups members but cannot by itself prove non-membership.

## Integration constraint
App.jsx owns the view mode (`hypergraph` | `linegraph`) through
`controlledViewMode`; the agent contract and persisted preferences know only
those two. V2 therefore adds an internal representation selector inside Viz
(Tubes | Bipartite | Matrix, native radios), active only in Hypergraph view,
default Tubes. Representation and ordering state are internal, not persisted,
not reported to App. Line Graph view is unchanged; the selector is hidden
there, and layout buttons are disabled in exact representations (layout
applies to Tubes).

## Representations
- **Bipartite:** displayed vertices (circles, left) and displayed hyperedges
  (rounded squares, right), one straight line per displayed incidence.
  Hover/click selects vertex or hyperedge through the existing
  selV/selHE/info machinery; selected/hovered incidence lines and endpoints
  are emphasized, others dimmed. Hyperedge squares use V1 identity/semantic
  colors; vertex fill follows the V1 color mode (identity default,
  algorithm-result, degree) and size-by-degree.
- **Matrix:** filled cell = displayed incidence. Rows are vertices and
  columns hyperedges, transposed automatically when displayed hyperedges
  outnumber displayed vertices (caption states the orientation; every cell
  internally carries both IDs). This is a fixed deterministic count rule;
  it does not maximise cell size and no such claim is made. Hover identifies
  the cell (`vertex × hyperedge`, displayed member yes/no, partial note);
  clicking a cell selects its hyperedge (documented choice). Row/column
  bands mark selection/hover.
  - **Exact mode** (effective on-screen cell ≥ 2 CSS px, V2-R01): each
    filled rect is contained within its cell bounds and never inflated to
    a minimum pixel size, so it cannot paint over an adjacent nonmember
    cell at any zoom.
  - **Density mode** (effective cell < 2 CSS px): individual membership
    is not visually resolvable, so unique occupied cells are aggregated
    into ~4 effective-px density blocks in a neutral grey palette
    (darker = larger proportion of the block's cells occupied, V2-R03),
    axis labels and selection bands are suppressed, the caption says
    "density view: individual membership not resolvable at this size",
    hover reports block aggregates only (occupied count, actual block
    capacity, percentage), and clicking neither selects an arbitrary
    vertex/hyperedge nor clears an existing selection (lists/search
    remain available). The mode is zoom-aware in both directions:
    zooming in restores exact cells once they reach 2 CSS px, zooming
    out demotes exact cells to density. Zoom scale is clamped to
    [0.1, 8], so a layout cell under 0.25px cannot reach exact mode by
    zoom alone and a layout cell over 20px cannot demote by zoom alone;
    reducing the preview or enlarging the canvas also changes the mode.
    Device pixel ratio does not enter the 2-CSS-px threshold (higher DPR
    rasterises the same CSS geometry more sharply; it does not make a
    sub-2-CSS-px cell individually identifiable). DPR is accounted in
    canvas backing-store sizing so drawn geometry is not upscaled.

## Ordering
Shared control: Source order | Displayed degree/size | Name. Degree/size
ordering uses **displayed** incidence counts from the bounded preview —
vertices by displayed degree desc, hyperedges by displayed size desc,
canonical-ID tie-breaks — and the caption says so explicitly. It never
claims complete-graph degree (that remains the V1 degree color/size
encoding, with its own legend). Name ordering is canonical ID order.

## Semantics
Both views show **displayed** (bounded-preview) incidence only: no line /
empty cell means "not a displayed member", and the caption states bounded
display when the preview is incomplete. A selected/hovered partially
displayed hyperedge reports "partially displayed: X of Y members", consistent
with V1. Update-preview semantic colors apply to hyperedge squares and
exact matrix cells and legend as in V1; degree encodings remain disabled
during update preview. In matrix **density** mode, update-state colors,
hyperedge identity and individual membership are explicitly unavailable:
blocks use a neutral palette encoding only occupied proportion, the legend
and update banner say update state is not shown (no added/removed
implication), and semantic legend swatches are suppressed. Zooming to exact
cells restores update-state colors. Algorithm traversal highlight is not
drawn in exact representations.

Density definition (V2-R03): for each block, density = unique occupied
cells / actual block capacity. Partial edge blocks use their true smaller
capacity; duplicate memberships or duplicate hyperedge IDs collapse to one
occupied cell and cannot inflate the count. Equal proportions render with
equal darkness regardless of absolute count.

Hit-geometry tolerance (V2-R02): bipartite hit-testing accepts exactly the
drawn shape including its centred stroke — vertex circle radius plus half
stroke width; hyperedge rounded square expanded by half stroke width in
every direction, including the corner-arc radius (3 + half stroke). No
additional hit slack is added. Canvas antialiasing may paint a faint
fringe of at most ~0.5 device px beyond that boundary; it is not part of
the shape and does not hit. The translucent emphasis halo around a
highlighted vertex and the matrix hover outline are decoration, not hit
regions. Boundary regressions cover straight edges, corner arcs,
square-corner misses, degree sizes, emphasis growth, and zooms
0.25/0.5/1/2/4 through the screen transform.

## Boundary (4 paths, stacked on Viz V1's 7)
| Operation | Path |
|---|---|
| Modify | src/components/Viz.jsx |
| Modify | src/visualization/previewGeometry.js |
| Add | tests/candy-viz-v2-exact-views.test.mjs |
| Add | docs/CANDY_VIZ_V2.md |
Pure helpers (ordering, bipartiteLayout, matrixLayout, hit tests, label
steps, density aggregation) live in previewGeometry.js, deterministic and
DOM-free; layouts are memoized on inputs/size/order and density blocks on
layout/zoom. Actual complexities (V displayed vertices, H displayed
hyperedges, I displayed incidences after per-hyperedge deduplication,
R/C matrix rows/columns, B occupied density blocks, B ≤ I):
- displayed-degree computation O(I) average (hash maps/sets); ordering
  O(V + H + I) source, plus O(V log V + H log H) comparison sort for
  name/degree modes. No stronger claim: sort cost is the platform
  Array.prototype.sort with a canonical-ID comparator.
- bipartiteLayout O(V + H + I) plus ordering; matrixLayout
  O(V + H + I) average plus ordering (hash dedupe of occupied cells).
- Density aggregation O(I) average (hash dedupe + grouping) plus
  O(B log B) to sort occupied blocks row-major; memoized per layout/zoom
  in Viz, so hover block lookup is an O(B) scan over the memoized array
  and drawing is O(B). Aggregation is not recomputed per hover.
- Bipartite rendering O(I + V + H); matrix exact rendering O(I + R + C)
  (bands/labels scan axes; grid lines O(R + C) when shown).
- Bipartite hit test O(V + H) linear scan; matrix cell hit O(1).
- Cell color lookup O(1) average via memoized canonical-ID map.
Rendering is bounded by the existing preview budgets (200 hyperedges /
1,000 vertices / 3,000 memberships). Max-budget fixture (200 hyperedges /
1,000 vertices / 3,000 incidences, Node): both layouts + density
aggregation + 400 hit tests measured in the tens of ms in the focused
test (exact figure printed by the test run); no browser frame-rate claim
is made from that number.

## Corrective revision (independent review, 2026-12-20)
1. Subpixel matrix spillover eliminated: exact rects contained in cells,
   never min-size inflated; below 2px cells the matrix is an explicitly
   captioned aggregated density view with no per-cell claim, no axis
   labels, aggregate hover, and no click-selection.
2. Bipartite hit-testing is render-equivalent: shared radius/half-side/
   stroke functions drive both drawing and hit tests, incl. size-by-degree
   and selected/hovered emphasis growth and rounded-corner cuts; screen
   points convert through the pan/zoom transform (tested at 0.5/1/2).
3. Controls/legends/captions are representation-aware: Matrix disables and
   explains vertex color/size encodings it does not render; its legend
   shows hyperedge identity/update colors (exact) or density meaning.
4. Per-cell hyperedge lookup removed (memoized canonical-ID map);
   complexities documented above.
5. Density axis-label suppression implemented; bipartite rows reserve
   header/caption bands (last row clears the caption overlay); long labels
   are maxWidth-bounded instead of clipping.
6. Transient hover/tooltip/hover-cell/gesture state clears on graph
   version, representation, ordering, view, preview-limit, canvas-size,
   reset and pointer-leave transitions; intentional selection persists
   across representation/ordering while displayed and clears when its
   entity leaves the displayed preview.
7. Update-preview banner, co-membership status (Tubes only), Reheat
   availability (Tubes force layout only), interaction instructions and
   algorithm-traversal limitation notice are representation-specific.
8. Transposition is documented as a deterministic count rule without a
   maximum-cell-size claim; normal/transposed membership and
   nonmembership are tested.

## Residual corrections (Layer 2 reconciliation, 2026-12-29)
- **V2-R01 zoom-aware matrix:** exact/density decided on effective
  on-screen cell size (layout cell × actual zoom scale, exact scale kept
  in state, not the rounded percentage); transitions both ways clear
  hover/tooltip claims from the other mode while preserving selection
  and pan; density blocks sized in effective pixels; grid lines and
  selection bands suppressed in density; density click selects nothing
  and clears nothing; aggregate hover makes no individual claim.
- **V2-R02 exact geometry:** corner-arc stroke expansion fixed (see
  tolerance above); shared draw/hit geometry helpers for circles,
  rounded squares, degree sizes, emphasis and stroke.
- **V2-R03 density semantics:** occupied proportion of actual block
  capacity, partial edge blocks, duplicate collapse, neutral palette,
  explicit update-state-unavailable wording in caption/legend/banner/
  hover; exact update behavior preserved.
- **V2-R04 qualification:** focused tests expanded in the same test path
  (zoom/DPR transitions, pan, gesture termination, same-version
  replacement, selection validity, sparse/dense/transposed, partial
  previews, V1 tubes, algorithm-result/degree encodings, workspace-
  restoration style replacement, bounded max fixture). Stage 5, Scope
  8F/8G history and full-suite preservation are run as regression, not
  re-implemented here. Complexity documented above from the code.

## Known limitations
- Label overlap at density (declutter steps + emphasized labels only);
  very long IDs are width-bounded (squeezed) rather than ellipsized.
  Zoom-restored exact mode keeps axis labels suppressed when the layout
  cell is under 3px (font and spacing scale together); hover identifies.
- Bipartite hit targets are exactly the drawn shapes (small at density);
  lists/search remain the reliable selection path.
- No keyboard cell navigation; lists/search remain the text alternative.
- Density mode cannot show update state or identity (by design, stated
  in the UI); exact mode or lists/search are required for that.
- Zoom clamp [0.1, 8] bounds zoom-only mode transitions (see Matrix).
- Native Chrome/Windows, narrow-layout, IndexedDB/cross-tab and
  max-budget browser performance qualification remain separate
  qualification work; update-preview screenshots are captured as Layer 2
  evidence where reachable, otherwise the blocker is recorded.
- Algorithm-result provenance remains deferred to Viz V3 (V1 decision).

## Qualification sketch
Ordering determinism/tie-breaks, layout counts, exact incidence cell/link
sets, transpose rule, hit tests incl. misses, partial-hyperedge counts,
subpixel/density behaviour, render-equivalent hit geometry across zoom and
emphasis, label suppression/margins, max-budget fixture (unit tests) plus
happy-dom/canvas integration: recorded cell-rect containment, density
caption/label suppression/aggregate hover/no click-select, bipartite
hover/select geometry, representation controls/legend, stale-state
transitions, search/selection, update-preview semantics. Preservation of
V1 + stage5 interaction suites; native Chrome at max preview budget, 200%
zoom, narrow viewport, all three representations × orderings.
