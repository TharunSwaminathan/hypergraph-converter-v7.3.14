# CANDY Visualization V1 — tube glyph, encodings, legend

Status: implemented in an isolated working copy for review; not committed,
not qualified. Baseline `46fc6fa058488120556de580e9c52311f89466a6`.
Design decisions approved by Tharun 2026-12-20: tube glyph, co-membership
lines default off, log degree scale, Viz V1 before Scope 8G. Corrective
revision after independent handoff review (performance, cache identity,
bounded-display semantics, algorithm-result naming, update-preview degree).
Presentation-only: no graph, algorithm, persistence, history, or authority
changes.

Boundary (7 paths):
- Modify `src/components/Viz.jsx`
- Modify `src/visualization/previewGeometry.js`
- Add `tests/candy-viz-v1-glyph-encodings.test.mjs`
- Add `docs/CANDY_VIZ_V1.md` (this document)
- Modify `tests/stage5-preview-dom-integration.test.mjs`
- Modify `tests/stage5-corrective-interaction.test.mjs`
- Modify `tests/stage5-corrective2-gesture-termination.test.mjs`

The three stage5 test modifications update click coordinates/assertions
from ellipse-ring geometry to tube geometry; no other existing tests change.

## What changed

### Hyperedge glyph: tube, not ellipse
The bounding ellipse implied membership for any non-member inside its
bounds. Each hyperedge is now a translucent thick tube (round joins/caps)
over the deterministic minimum spanning tree of its **displayed** member
positions (dense Prim, O(k²) for k displayed members, start at smallest
canonical vertex ID, ties broken by distance then canonical from/to IDs —
proven equivalent to the brute-force cross-cut semantics in tests).
Size-1 hyperedges draw as a disc, size-2 as a capsule. Selecting or
hovering a tube rings its displayed member vertices. The old
`computeHyperedgeBounds` / `hitHyperedgeRing` exports remain for
compatibility; the canvas no longer uses them.

Tube topology is cached under a structured identity — JSON of sorted
[canonical ID, rounded X, rounded Y] triples on a 4px grid — so IDs
containing separator/control characters cannot collide across member
sets, coordinates stay associated with their vertex, and force-layout
motion does not flip the spanning tree every frame. Rendering and
hit-testing share one resolution path (`resolveTube`): same cache, same
topology, endpoint coordinates and label anchor refreshed to current
positions, and the hit threshold uses the drawn radius (selected/hovered
tubes are drawn thicker). Hit-testing is distance to the tube centreline
(nearest wins; tolerance zoom-scaled). Node hit-testing never shrinks
below the drawn node radius at high zoom.

### Bounded display: displayed membership, stated
The preview budget (200 hyperedges / 1,000 vertices / 3,000 memberships)
can truncate a hyperedge's membership. Tubes and member rings therefore
represent **displayed** members, and the caption says so. When the
preview is incomplete the caption notes bounded display, and selecting
or hovering a partially displayed hyperedge reports
"partially displayed: X of Y members" in its info.

### Co-membership projection lines: opt-in
Default off in Hypergraph view. The toggle is labelled
"Co-membership projection lines (derived, not hyperedges)".
Line Graph view and the overlay budget/fair-share logic are unchanged.

### Encodings (state internal to Viz; no new App props)
- **Color mode** (native radios): Hyperedge identity | Algorithm result |
  Vertex degree.
  - Identity: first 15 hyperedges in display order get palette colors;
    beyond that, neutral gray. Colors are never cycled, so a shared color
    always means the same hyperedge. Legend and side-list swatches show
    the color actually drawn, including update-state overrides with
    [inserted]/[deleted]/… annotation.
  - Algorithm result: colors from the existing `componentColors` prop,
    which carries Connected Components **or K-Core** result colors
    depending on the latest run. Viz receives no provenance, so the mode
    is named for what it is; provenance-accurate labels ("Component" vs
    "Coreness") require App/useAlgorithms changes and are explicitly
    deferred to a boundary expansion. The radio is disabled with an
    explanation until such a result exists, and selecting it then losing
    the result falls back to identity automatically.
  - Degree: sequential single-hue scale on a **log scale** (stated in the
    legend), over exact degree computed from the complete graph — never
    the bounded preview. Legend endpoints are complete-graph min/max over
    all vertices. Hover/selection degree text likewise reports
    complete-graph degree.
- **Size by degree** (checkbox): radius ∝ √degree, clamped to [6, 18]px;
  hit radius follows the drawn radius.
- **Update preview:** while pending-update semantics are shown, the
  collection mixes proposed and deleted hyperedges, so degree would
  correspond to neither graph. Both degree encodings (color and size)
  are disabled with an explanation and fall back if active; degree text
  is omitted rather than mislabelled. Dynamic-update semantics colors
  (inserted/deleted/replaced/unchanged) still override identity color;
  legend entries appear only when such semantics are present. Deleted
  tubes keep a dashed stroke.

### Labels, legend, caption
Vertex labels show at a zoom threshold that rises with vertex count, or
when the vertex is selected/hovered/searched. Hyperedge labels show for
the first 15 colored hyperedges plus selected/hovered/searched ones, and
anchor on the tube (longest MST segment), not the centroid. An HTML
legend (screen-reader readable, not canvas-drawn) and a semantics
caption under the canvas state what tube/color/size mean — including
displayed-vs-complete membership — updated per color mode, overlay
toggle, and bounded-display state. Color is never the only channel:
identity also via label, degree via hover/selection text.

## Determinism
Glyph geometry and encoding helpers in `previewGeometry.js` are pure:
same member IDs + positions ⇒ same tube, same colors, same legend.
Covered by `tests/candy-viz-v1-glyph-encodings.test.mjs`, including
dense-Prim equivalence against a brute-force reference on seeded cases
with exact ties, adversarial cache-key IDs, a false-membership fixture
(non-member inside the old ellipse, outside the tube), partial-display
accounting, degree-from-complete-graph under a bounded preview, and
palette exhaustion without cycling.

## Known limits / not in V1
- A tube bend can still visually enclose area; the caption states area
  inside a bend is not membership, and member ringing gives displayed
  membership. Bipartite/matrix exact views are V2.
- Algorithm-result provenance labels deferred (see above).
- Very large hyperedges (size 50+) can look scribbly as tubes; a hybrid
  glyph was deferred pending a mock.
- Palette is unchanged (shared with other panels); a colorblind-safe
  palette is a separate wider change.
- No SVG/publication export (V4), no analysis-linked layouts (V3),
  preview budgets unchanged.


## Decisions (2026-12-20, Tharun/GPT review)
- Algorithm-result mode accepted as the V1 design within the seven-path
  boundary. No App.jsx/useAlgorithms.js provenance changes; algorithm identity
  is never inferred from color values. Legend describes displayed distinct
  result colors only, without implying component or K-Core shell counts.
  Explicit provenance/snapshot binding/component IDs/coreness legends are
  deferred to a separately authorized Visualization V3 scope.
- Sequencing: separate visualization track. This patch remains isolated until
  Scope 8G completes implementation, qualification and production promotion
  on its frozen baseline. No integration into the 8G worktree, no frozen
  evidence changes, no 8G baseline reconciliation. After 8G promotion, Viz V1
  requires fresh reconciliation against the new production baseline,
  independent review, and separately authorized Codex integration/qualification.
  This supersedes the earlier Viz-before-8G sequencing proposal.
- Independent corrective review: V2 patch applied against qualified 8F
  baseline, focused test passed, 1,000-member MST median 53.83 ms, cache
  collision resolved. Not complete product qualification. Known limitations
  retained: native browser performance, narrow-layout readability, label
  overlap, complete interaction verification.
