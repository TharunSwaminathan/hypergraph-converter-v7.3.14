import assert from "node:assert/strict";
import {
  bipartiteHyperedgeHalfSide,
  bipartiteHyperedgeHitGeometry,
  bipartiteVertexHitRadius,
  effectiveMatrixCellDevicePx,
  effectiveMatrixCellPx,
  matrixAxisLabelsVisible,
  matrixDensityFill,
  matrixDensityPerBlock,
  bipartiteLayout,
  bipartiteStrokeWidth,
  bipartiteVertexDrawRadius,
  displayedVertexDegrees,
  hitBipartiteNode,
  hitBipartiteNodeScreen,
  hitMatrixCell,
  labelStepFor,
  matrixCellRect,
  matrixDensityBlocks,
  matrixLayout,
  matrixRenderMode,
  orderDisplayedHyperedges,
  orderDisplayedVertices,
  partialDisplayInfo,
  vertexRadiusForDegree,
  BIPARTITE_BOTTOM_RESERVE,
  BIPARTITE_TOP_RESERVE,
  MATRIX_EXACT_MIN_CELL_PX,
} from "../src/visualization/previewGeometry.js";

const he = (id, vertices) => ({ id, vertices });
const graph = [he("h2", ["b", "c"]), he("h0", ["a", "b", "c"]), he("h1", ["a", "d"])];
const verts = ["a", "b", "c", "d"];

// --- Ordering: deterministic, tie-broken, non-mutating -----------------------
assert.deepEqual([...displayedVertexDegrees(graph)], [["b", 2], ["c", 2], ["a", 2], ["d", 1]]);
assert.deepEqual(orderDisplayedVertices(verts, graph, "source").map(e => e.id), ["a", "b", "c", "d"]);
assert.deepEqual(orderDisplayedVertices(verts, graph, "degree").map(e => e.id), ["a", "b", "c", "d"],
  "displayed degree desc, canonical ID breaks the a/b/c tie");
assert.deepEqual(orderDisplayedVertices(["d", "c", "b", "a"], graph, "name").map(e => e.id), ["a", "b", "c", "d"]);
assert.deepEqual(orderDisplayedHyperedges(graph, "source").map(e => e.id), ["h2", "h0", "h1"]);
assert.deepEqual(orderDisplayedHyperedges(graph, "degree").map(e => e.id), ["h0", "h1", "h2"],
  "displayed size desc (3,2,2), canonical ID breaks h1/h2 tie");
assert.deepEqual(orderDisplayedHyperedges(graph, "name").map(e => e.id), ["h0", "h1", "h2"]);
assert.deepEqual(graph.map(h => h.id), ["h2", "h0", "h1"], "input order not mutated");
assert.equal(orderDisplayedVertices(verts, graph, "degree")[0].displayedDegree, 2);
assert.equal(orderDisplayedHyperedges(graph, "degree")[0].displayedSize, 3);

// --- Label declutter step ------------------------------------------------------
assert.equal(labelStepFor(10, 464), 1);
assert.equal(labelStepFor(100, 464), 4, "ceil(100 / floor(464/14))");
assert.equal(labelStepFor(0, 464), 1);
assert.equal(labelStepFor(1, 0), 1);

// --- Bipartite layout -----------------------------------------------------------
const bip = bipartiteLayout({ vertices: verts, hyperedges: graph, width: 800, height: 520, order: "source" });
assert.equal(bip.vertexNodes.length, 4);
assert.equal(bip.hyperedgeNodes.length, 3);
assert.equal(bip.links.length, 7, "one link per displayed incidence");
assert.ok(bip.vertexNodes.every(n => n.x < bip.hyperedgeNodes[0].x), "vertices left of hyperedges");
assert.deepEqual(
  bip.links.map(l => `${l.vertexId}:${l.hyperedgeId}`).sort(),
  ["a:h0", "a:h1", "b:h0", "b:h2", "c:h0", "c:h2", "d:h1"],
  "link set equals displayed memberships exactly",
);
const bipDegree = bipartiteLayout({ vertices: verts, hyperedges: graph, width: 800, height: 520, order: "degree" });
assert.deepEqual(bipDegree.hyperedgeNodes.map(n => n.id), ["h0", "h1", "h2"]);
const bipSingle = bipartiteLayout({ vertices: ["x"], hyperedges: [he("h", ["x"])], width: 800, height: 520 });
assert.equal(bipSingle.vertexNodes[0].y, (BIPARTITE_TOP_RESERVE + 520 - BIPARTITE_BOTTOM_RESERVE) / 2, "single node centred in reserved band");
assert.equal(bipSingle.links.length, 1);
const bipEmpty = bipartiteLayout({ vertices: [], hyperedges: [], width: 800, height: 520 });
assert.equal(bipEmpty.links.length, 0);

// --- Bipartite hit testing -------------------------------------------------------
const vNode = bip.vertexNodes[0];
assert.equal(hitBipartiteNode(bip, vNode.x, vNode.y)?.kind, "vertex");
assert.equal(hitBipartiteNode(bip, vNode.x, vNode.y)?.id, "a");
const hNode = bip.hyperedgeNodes[0];
assert.equal(hitBipartiteNode(bip, hNode.x + 5, hNode.y)?.kind, "hyperedge");
assert.equal(hitBipartiteNode(bip, 400, 260), null, "empty middle misses");
assert.equal(hitBipartiteNode(null, 0, 0), null);

// --- Matrix layout: orientation, cells, transpose --------------------------------
const mat = matrixLayout({ vertices: verts, hyperedges: graph, width: 800, height: 520, order: "source" });
assert.equal(mat.transposed, false, "4 vertices > 3 hyperedges: rows are vertices");
assert.deepEqual(mat.rows.map(r => r.id), ["a", "b", "c", "d"]);
assert.deepEqual(mat.cols.map(c => c.id), ["h2", "h0", "h1"]);
assert.equal(mat.cells.length, 7, "filled cells equal displayed incidences");
assert.deepEqual(
  mat.cells.map(c => `${c.vertexId}:${c.hyperedgeId}`).sort(),
  ["a:h0", "a:h1", "b:h0", "b:h2", "c:h0", "c:h2", "d:h1"],
);
const manyEdges = Array.from({ length: 10 }, (_, i) => he(`e${i}`, ["a", "b"]));
const matT = matrixLayout({ vertices: ["a", "b"], hyperedges: manyEdges, width: 800, height: 520 });
assert.equal(matT.transposed, true, "more hyperedges than vertices transposes");
assert.equal(matT.rows[0].kind, "hyperedge");
assert.equal(matT.cols[0].kind, "vertex");
assert.equal(matT.cells.length, 20);
assert.ok(matT.cells.every(c => c.vertexId === "a" || c.vertexId === "b"));

// --- Matrix hit testing ------------------------------------------------------------
const cellA0 = mat.cells.find(c => c.vertexId === "a" && c.hyperedgeId === "h0");
const hitMember = hitMatrixCell(mat, cellA0.x + cellA0.width / 2, cellA0.y + cellA0.height / 2);
assert.equal(hitMember.member, true);
assert.equal(hitMember.vertexId, "a");
assert.equal(hitMember.hyperedgeId, "h0");
// a is not in h2 (first column, first row).
const hitNonMember = hitMatrixCell(mat, mat.originX + mat.cellSize / 2, mat.originY + mat.cellSize / 2);
assert.equal(hitNonMember.member, false);
assert.equal(hitNonMember.hyperedgeId, "h2");
assert.equal(hitMatrixCell(mat, 0, 0), null, "outside grid misses");
assert.equal(hitMatrixCell(matT, matT.cells[0].x + 1, matT.cells[0].y + 1)?.member, true,
  "transposed hit still resolves vertex/hyperedge correctly");

// --- Partial hyperedge: cells/links count displayed members only -------------------
const fullMembers = Array.from({ length: 1200 }, (_, i) => `v${i}`);
const displayedMembers = fullMembers.slice(0, 1000);
const partial = partialDisplayInfo(displayedMembers, fullMembers);
assert.deepEqual(partial, { displayed: 1000, total: 1200, partial: true });
const partialMat = matrixLayout({
  vertices: displayedMembers,
  hyperedges: [he("big", displayedMembers)],
  width: 800, height: 520,
});
assert.equal(partialMat.cells.length, 1000, "cells equal displayed members, not total");
const partialBip = bipartiteLayout({
  vertices: displayedMembers,
  hyperedges: [he("big", displayedMembers)],
  width: 800, height: 520,
});
assert.equal(partialBip.links.length, 1000);

// --- Correction 1: subpixel spillover / density mode -------------------------
assert.equal(matrixRenderMode(0.45), "density");
assert.equal(matrixRenderMode(MATRIX_EXACT_MIN_CELL_PX - 0.01), "density");
assert.equal(matrixRenderMode(MATRIX_EXACT_MIN_CELL_PX), "exact");
assert.equal(matrixRenderMode(12), "exact");
// Reviewer fixture scale: 1000 vertices x 200 hyperedges in 800x520.
const denseVerts = Array.from({ length: 1000 }, (_, i) => `v${i}`);
const denseEdges = Array.from({ length: 200 }, (_, i) => he(`e${i}`, [`v${i}`, `v${(i + 1) % 1000}`, `v${(i + 500) % 1000}`]));
const denseMat = matrixLayout({ vertices: denseVerts, hyperedges: denseEdges, width: 800, height: 520 });
assert.ok(denseMat.cellSize < 0.5, `dense cellSize ${denseMat.cellSize}`);
assert.equal(denseMat.densityMode, true);
assert.equal(denseMat.renderMode, "density");
assert.equal(denseMat.axisLabelsVisible, false, "density suppresses axis labels");
// Exact rects are contained in their cells and never cover adjacent centres.
for (const layout of [mat, matT, matrixLayout({ vertices: verts, hyperedges: graph, width: 200, height: 140 })]) {
  if (layout.densityMode) continue;
  for (const cell of layout.cells) {
    const rect = matrixCellRect(cell);
    assert.ok(rect.x >= cell.x && rect.y >= cell.y
      && rect.x + rect.width <= cell.x + cell.width + 1e-9
      && rect.y + rect.height <= cell.y + cell.height + 1e-9,
    "exact rect contained in its cell");
    // Adjacent cell centres (right/below) are outside the rect.
    assert.ok(!(rect.x <= cell.x + cell.width * 1.5 && cell.x + cell.width * 1.5 <= rect.x + rect.width));
    assert.ok(!(rect.y <= cell.y + cell.height * 1.5 && cell.y + cell.height * 1.5 <= rect.y + rect.height));
  }
}
// Density blocks aggregate, are contained in grid, counts sum to incidences.
const blocks = matrixDensityBlocks(denseMat);
assert.ok(blocks.length > 0 && blocks.length < denseMat.cells.length);
assert.equal(blocks.reduce((sum, b) => sum + b.count, 0), denseMat.cells.length);
for (const block of blocks) {
  assert.ok(block.x >= denseMat.originX - 1e-9 && block.y >= denseMat.originY - 1e-9);
  assert.ok(block.x + block.width <= denseMat.originX + denseMat.cellSize * denseMat.cols.length + 1e-6);
  assert.ok(block.y + block.height <= denseMat.originY + denseMat.cellSize * denseMat.rows.length + 1e-6);
  assert.ok(block.density > 0 && block.density <= 1);
}
assert.deepEqual(matrixDensityBlocks(null), []);

// --- Correction 5: label margins / last row -----------------------------------
const manyBip = bipartiteLayout({ vertices: denseVerts.slice(0, 100), hyperedges: denseEdges.slice(0, 50), width: 800, height: 520 });
for (const node of [...manyBip.vertexNodes, ...manyBip.hyperedgeNodes]) {
  assert.ok(node.y >= BIPARTITE_TOP_RESERVE, "below header reserve");
  assert.ok(node.y <= 520 - BIPARTITE_BOTTOM_RESERVE, "above caption reserve (last row)");
  assert.ok(node.y + 3 < 520 - 12, "label baseline clears caption overlay band");
}
assert.ok(denseMat.originY + denseMat.cellSize * denseMat.rows.length <= 520 - 34 + 1e-6,
  "matrix grid clears bottom caption reserve");

// --- Correction 2: render-equivalent bipartite hit testing ---------------------
const hitLayout = bipartiteLayout({ vertices: verts, hyperedges: graph, width: 800, height: 520 });
const vA = hitLayout.vertexNodes.find(n => n.id === "a");
const plainOpts = { radiusForVertex: () => 8 };
const plainRadius = bipartiteVertexDrawRadius(8, false) + bipartiteStrokeWidth("vertex", false) / 2;
assert.equal(hitBipartiteNode(hitLayout, vA.x + plainRadius - 0.1, vA.y, plainOpts)?.id, "a",
  "point inside drawn circle hits");
assert.equal(hitBipartiteNode(hitLayout, vA.x + plainRadius + 0.5, vA.y, plainOpts), null,
  "point outside drawn circle misses (no 16px threshold)");
assert.equal(hitBipartiteNode(hitLayout, vA.x, vA.y - plainRadius - 2, plainOpts), null);
// Size-by-degree radius is honoured.
const degreeOpts = { radiusForVertex: node => vertexRadiusForDegree(node.id === "a" ? 25 : 1) };
const degreeRadius = bipartiteVertexDrawRadius(vertexRadiusForDegree(25), false)
  + bipartiteStrokeWidth("vertex", false) / 2;
assert.ok(degreeRadius > plainRadius + 5);
assert.equal(hitBipartiteNode(hitLayout, vA.x + degreeRadius - 0.1, vA.y, degreeOpts)?.id, "a");
assert.equal(hitBipartiteNode(hitLayout, vA.x + degreeRadius + 0.5, vA.y, degreeOpts), null);
// Emphasized (selected/hovered) growth is honoured.
const emphOpts = { radiusForVertex: () => 8, emphasizedVertexIds: new Set(["a"]) };
const emphRadius = bipartiteVertexDrawRadius(8, true) + bipartiteStrokeWidth("vertex", true) / 2;
assert.equal(hitBipartiteNode(hitLayout, vA.x + emphRadius - 0.1, vA.y, emphOpts)?.id, "a");
assert.equal(hitBipartiteNode(hitLayout, vA.x + emphRadius - 0.1, vA.y, plainOpts), null,
  "same point misses when not emphasized: hit follows drawn size");
// Hyperedge rounded square incl. corner cut and emphasis.
const hNode2 = hitLayout.hyperedgeNodes[0];
const half = bipartiteHyperedgeHalfSide(false) + bipartiteStrokeWidth("hyperedge", false) / 2;
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + half - 0.1, hNode2.y, plainOpts)?.kind, "hyperedge");
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + half + 0.5, hNode2.y, plainOpts), null);
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + half - 0.2, hNode2.y + half - 0.2, plainOpts), null,
  "rounded corner cut misses");
const emphHalf = bipartiteHyperedgeHalfSide(true) + bipartiteStrokeWidth("hyperedge", true) / 2;
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + emphHalf - 0.1, hNode2.y,
  { ...plainOpts, emphasizedHyperedgeIds: new Set([String(hNode2.id)]) })?.kind, "hyperedge");
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + emphHalf - 0.1, hNode2.y, plainOpts), null);
// Zoom consistency through screen transform at 0.5 / 1 / 2.
for (const scale of [0.5, 1, 2]) {
  const transform = { x: 30, y: -12, s: scale };
  const inside = { x: transform.x + (vA.x + plainRadius - 0.1) * scale, y: transform.y + vA.y * scale };
  const outside = { x: transform.x + (vA.x + plainRadius + 1) * scale, y: transform.y + vA.y * scale };
  assert.equal(hitBipartiteNodeScreen(hitLayout, inside.x, inside.y, transform, plainOpts)?.id, "a",
    `zoom ${scale}: inside drawn shape hits`);
  assert.equal(hitBipartiteNodeScreen(hitLayout, outside.x, outside.y, transform, plainOpts), null,
    `zoom ${scale}: outside drawn shape misses`);
}

// --- Correction 8: transposition determinism, membership + nonmembership ------
assert.equal(matrixLayout({ vertices: ["a", "b"], hyperedges: manyEdges, width: 800, height: 520 }).transposed, true);
assert.equal(matrixLayout({ vertices: verts, hyperedges: graph, width: 800, height: 520 }).transposed, false);
assert.equal(matrixLayout({ vertices: ["a", "b", "c"], hyperedges: graph, width: 800, height: 520 }).transposed, false,
  "equal counts do not transpose");
// Transposed nonmember: e0 contains a,b only in manyEdges variant with c absent.
const matT2 = matrixLayout({ vertices: ["a", "b", "c"], hyperedges: [he("e0", ["a"]), he("e1", ["b"]), he("e2", ["c"]), he("e3", ["a", "c"])], width: 800, height: 520 });
assert.equal(matT2.transposed, true);
const cellOf = (layout, vertexId, hyperedgeId) => {
  const row = layout.rows.findIndex(r => String(r.id) === String(layout.transposed ? hyperedgeId : vertexId));
  const col = layout.cols.findIndex(c => String(c.id) === String(layout.transposed ? vertexId : hyperedgeId));
  return hitMatrixCell(layout, layout.originX + (col + 0.5) * layout.cellSize, layout.originY + (row + 0.5) * layout.cellSize);
};
assert.equal(cellOf(matT2, "a", "e0").member, true);
assert.equal(cellOf(matT2, "b", "e0").member, false, "transposed nonmembership");
assert.equal(cellOf(mat, "d", "h0").member, false, "normal nonmembership");
assert.equal(cellOf(mat, "d", "h1").member, true);


// --- V2-R01: zoom-aware exact/density on effective CSS cell size -------------
for (const [cell, zoom, mode] of [
  [1.44, 1, "density"], [1.44, 1.38, "density"], [1.44, 1.39, "exact"],
  [1.44, 2, "exact"], [1.44, 8, "exact"],
  [12, 1, "exact"], [12, 0.2, "exact"], [12, 0.16, "density"], [12, 0.1, "density"],
  [2, 1, "exact"], [2, 0.99, "density"], [0.45, 4, "density"], [0.45, 4.45, "exact"],
  [0, 8, "density"], [Number.NaN, 2, "density"], [3, 0, "exact"], [3, -1, "exact"],
]) {
  assert.equal(matrixRenderMode(cell, zoom), mode, `cell ${cell} zoom ${zoom} -> ${mode}`);
  assert.ok(Math.abs(effectiveMatrixCellPx(cell, zoom)
    - cell * (zoom > 0 ? zoom : 1)) < 1e-9 || Number.isNaN(cell));
}
// DPR rasterises sharper but does not change the CSS-px threshold.
for (const dpr of [1, 1.25, 1.5, 2, 3]) {
  assert.equal(matrixRenderMode(1.44, 1), "density", `DPR ${dpr} must not promote density to exact`);
  assert.ok(Math.abs(effectiveMatrixCellDevicePx(1.44, 1, dpr) - 1.44 * dpr) < 1e-9);
  assert.ok(Math.abs(effectiveMatrixCellDevicePx(1.44, 2, dpr) - 2.88 * dpr) < 1e-9);
}
// Same layout transitions both ways purely by zoom; labels follow mode.
assert.equal(matrixRenderMode(denseMat.cellSize, 1), "density");
assert.equal(matrixRenderMode(denseMat.cellSize, 8), "exact", "zoom in restores exact");
assert.equal(matrixRenderMode(mat.cellSize, 0.01), "density", "zoom out demotes exact");
assert.equal(matrixAxisLabelsVisible(mat, 1), true);
assert.equal(matrixAxisLabelsVisible(mat, 0.01), false, "labels suppressed when zoomed to density");
assert.equal(matrixAxisLabelsVisible(denseMat, 8), false,
  "zoom-restored exact keeps labels suppressed (layout cell < 3px); hover identifies");
// Exact rects stay inside their cell at every zoom (no inflation/spill).
for (const zoom of [0.1, 0.5, 1, 2, 8]) {
  for (const cell of mat.cells) {
    const rect = matrixCellRect(cell);
    assert.ok((rect.x - cell.x) * zoom >= 0
      && (rect.x + rect.width - (cell.x + cell.width)) * zoom <= 1e-9,
    `zoom ${zoom}: rect contained in cell on screen`);
  }
}
// Density blocks stay bounded aggregates (~4 effective px) at any zoom.
for (const zoom of [0.1, 0.25, 0.5, 1, 2, 4]) {
  if (matrixRenderMode(denseMat.cellSize, zoom) !== "density") continue;
  const zoomBlocks = matrixDensityBlocks(denseMat, 4, zoom);
  assert.equal(zoomBlocks.reduce((sum, b) => sum + b.count, 0), denseMat.cells.length,
    `zoom ${zoom}: block counts sum to unique occupied cells`);
  for (const block of zoomBlocks) {
    assert.ok(block.width * zoom < 4 + effectiveMatrixCellPx(denseMat.cellSize, zoom) + 1e-9,
      `zoom ${zoom}: block screen width bounded`);
    assert.ok(block.density > 0 && block.density <= 1);
  }
}
assert.equal(matrixDensityPerBlock(1.44, 4, 1), 3);
assert.equal(matrixDensityPerBlock(1.44, 4, 0.5), 6, "zoom out aggregates more cells per block");

// --- V2-R02: rounded-corner / stroke boundary geometry -----------------------
for (const emphasized of [false, true]) {
  const geo = bipartiteHyperedgeHitGeometry(emphasized);
  const stroke = bipartiteStrokeWidth("hyperedge", emphasized);
  assert.equal(geo.half, bipartiteHyperedgeHalfSide(emphasized) + stroke / 2);
  assert.equal(geo.cornerRadius, 3 + stroke / 2, "corner arc expands by half stroke");
  const opts = { ...plainOpts, emphasizedHyperedgeIds: emphasized ? new Set([String(hNode2.id)]) : null };
  // Straight-edge stroke boundary: on the boundary hits, just outside misses.
  assert.equal(hitBipartiteNode(hitLayout, hNode2.x + geo.half, hNode2.y, opts)?.kind, "hyperedge",
    `emphasized=${emphasized}: stroke outer boundary hits`);
  assert.equal(hitBipartiteNode(hitLayout, hNode2.x + geo.half + 0.01, hNode2.y, opts), null,
    `emphasized=${emphasized}: just outside stroke misses`);
  // Corner arc: point on the diagonal arc hits, just outside misses, and
  // the square-corner point outside the rounded rect never hits.
  const inner = geo.half - geo.cornerRadius;
  const onArc = inner + (geo.cornerRadius - 0.01) / Math.SQRT2; // just inside arc (float-safe)
  assert.equal(hitBipartiteNode(hitLayout, hNode2.x + onArc, hNode2.y + onArc, opts)?.kind, "hyperedge",
    "point on corner arc hits");
  const offArc = inner + (geo.cornerRadius + 0.05) / Math.SQRT2;
  assert.equal(hitBipartiteNode(hitLayout, hNode2.x + offArc, hNode2.y + offArc, opts), null,
    "point just outside corner arc misses");
  assert.equal(hitBipartiteNode(hitLayout, hNode2.x + geo.half - 0.05, hNode2.y + geo.half - 0.05, opts), null,
    "square corner outside rounded rect misses");
}
// Regression for the pre-residual corner bug (half expanded, corner radius
// kept at 3): this point was accepted although outside the drawn stroke.
assert.equal(hitBipartiteNode(hitLayout, hNode2.x + 7.6, hNode2.y + 7.6, plainOpts), null,
  "corner point outside drawn stroke must miss (V2-R02)");
// Vertex circle boundary incl. degree size + emphasis, at several zooms.
for (const [base, emphasized] of [[8, false], [8, true], [vertexRadiusForDegree(25), false], [vertexRadiusForDegree(25), true]]) {
  const radius = bipartiteVertexHitRadius(base, emphasized);
  const opts = { radiusForVertex: () => base, emphasizedVertexIds: emphasized ? new Set(["a"]) : null };
  assert.equal(hitBipartiteNode(hitLayout, vA.x + radius, vA.y, opts)?.id, "a");
  assert.equal(hitBipartiteNode(hitLayout, vA.x + radius + 0.01, vA.y, opts), null);
  for (const scale of [0.25, 0.5, 1, 2, 4]) {
    const transform = { x: 17, y: -9, s: scale };
    assert.equal(hitBipartiteNodeScreen(hitLayout,
      transform.x + (vA.x + radius - 0.05) * scale, transform.y + vA.y * scale, transform, opts)?.id, "a",
    `zoom ${scale}: inside drawn circle hits`);
    assert.equal(hitBipartiteNodeScreen(hitLayout,
      transform.x + (vA.x + radius + 0.5) * scale, transform.y + vA.y * scale, transform, opts), null,
    `zoom ${scale}: outside drawn circle misses`);
  }
}

// --- V2-R03: density = occupied proportion of actual block capacity ---------
const synthLayout = {
  cellSize: 1, originX: 0, originY: 0,
  rows: Array.from({ length: 5 }, (_, i) => ({ id: `r${i}` })),
  cols: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}` })),
  cells: [
    // top-left 4x4 block: 8 unique occupied of 16 -> 0.5 (plus duplicates)
    ...Array.from({ length: 8 }, (_, i) => ({ row: Math.floor(i / 4), col: i % 4 })),
    { row: 0, col: 0 }, { row: 0, col: 0 }, { row: 1, col: 1 },
    // right partial block: 2 of (4 rows x 1 col) -> 0.5, same density
    { row: 0, col: 4 }, { row: 1, col: 4 },
    // bottom partial block: 1 of (1 x 4) -> 0.25; corner block 1 of 1 -> 1
    { row: 4, col: 0 }, { row: 4, col: 4 },
  ],
};
const synthBlocks = matrixDensityBlocks(synthLayout, 4, 1);
const blockAt = (r, c) => synthBlocks.find(b => b.blockRow === r && b.blockCol === c);
assert.equal(blockAt(0, 0).count, 8, "duplicates do not inflate occupied count");
assert.equal(blockAt(0, 0).capacity, 16);
assert.equal(blockAt(0, 0).density, 0.5);
assert.equal(blockAt(0, 1).capacity, 4, "partial edge block uses actual capacity");
assert.equal(blockAt(0, 1).density, 0.5, "same proportion, different count, same density");
assert.equal(blockAt(1, 0).capacity, 4);
assert.equal(blockAt(1, 0).density, 0.25);
assert.equal(blockAt(1, 1).capacity, 1);
assert.equal(blockAt(1, 1).density, 1);
assert.equal(matrixDensityFill(blockAt(0, 0).density), matrixDensityFill(blockAt(0, 1).density),
  "fill encodes proportion, not absolute count");
assert.match(matrixDensityFill(0.5), /^rgba\(71,85,105,/);
assert.ok(parseFloat(matrixDensityFill(1).split(",")[3]) > parseFloat(matrixDensityFill(0.25).split(",")[3]),
  "darker = larger occupied proportion");
// Duplicate hyperedge IDs / memberships never double-count cells.
const dupMat = matrixLayout({
  vertices: ["a", "b"],
  hyperedges: [he("h", ["a", "a", "b"]), he("h", ["a", "b"])],
  width: 800, height: 520,
});
assert.equal(dupMat.cells.length, 2, "duplicate IDs/memberships collapse to unique cells");
// Sparse vs dense vs transposed density counts are exact unique totals.
for (const layout of [mat, matT, denseMat]) {
  const total = matrixDensityBlocks(layout, 4, 0.5).reduce((sum, b) => sum + b.count, 0);
  assert.equal(total, new Set(layout.cells.map(c => `${c.row}:${c.col}`)).size);
}

// --- Max bounded-preview fixture: layout + hit timing sanity -------------------
const maxVerts = denseVerts;
const maxEdges = Array.from({ length: 200 }, (_, i) => he(`m${i}`,
  Array.from({ length: 15 }, (_, j) => `v${(i * 15 + j) % 1000}`)));
const t0 = performance.now();
const maxBip = bipartiteLayout({ vertices: maxVerts, hyperedges: maxEdges, width: 800, height: 520, order: "degree" });
const maxMat = matrixLayout({ vertices: maxVerts, hyperedges: maxEdges, width: 800, height: 520, order: "degree" });
const maxBlocks = matrixDensityBlocks(maxMat);
let hitCount = 0;
for (let i = 0; i < 200; i += 1) {
  if (hitBipartiteNode(maxBip, maxBip.vertexNodes[i].x, maxBip.vertexNodes[i].y, plainOpts)) hitCount += 1;
  if (hitMatrixCell(maxMat, maxMat.originX + i, maxMat.originY + i)) hitCount += 1;
}
const maxMs = performance.now() - t0;
assert.equal(maxBip.links.length, 3000);
assert.equal(maxMat.cells.length, 3000);
assert.equal(maxMat.densityMode, true);
assert.equal(maxBlocks.reduce((sum, b) => sum + b.count, 0), 3000);
assert.ok(hitCount > 0);
assert.ok(maxMs < 5000, `max fixture layout+hit took ${maxMs}ms`);
console.log(`max bounded-preview fixture (200 HE / 1000 V / 3000 incidences): layout+density+400 hits ${maxMs.toFixed(1)}ms`);

console.log("CANDY Viz V2 exact views passed.");

// --- DOM/canvas integration (happy-dom + Vite, pattern from stage5) ----------
{
  const { Window } = await import("happy-dom");
  const { createServer } = await import("vite");
  const window = new Window({ url: "http://localhost:5173/" });
  globalThis.window = window;
  globalThis.document = window.document;
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
  Object.defineProperty(window, "devicePixelRatio", { value: 1, configurable: true });
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.HTMLCanvasElement = window.HTMLCanvasElement;
  globalThis.Event = window.Event;
  globalThis.MouseEvent = window.MouseEvent;
  globalThis.WheelEvent = window.WheelEvent;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const rafCallbacks = new Map();
  let nextRafId = 1;
  globalThis.requestAnimationFrame = cb => { const id = nextRafId++; rafCallbacks.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = id => { rafCallbacks.delete(id); };
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  const probe = { fillRects: [], arcs: [], texts: [] };
  const ctx = {
    setTransform() {}, clearRect() {}, save() {}, restore() {}, scale() {}, translate() {}, rotate() {},
    beginPath() {}, ellipse() {}, fill() {}, stroke() {}, setLineDash() {}, moveTo() {}, lineTo() {},
    rect() {}, roundRect() {}, strokeRect() {},
    arc(x, y, radius) { probe.arcs.push({ x, y, radius }); },
    fillRect(x, y, width, height) { probe.fillRects.push({ x, y, width, height, fillStyle: this.fillStyle }); },
    fillText(text, x, y, maxWidth) { probe.texts.push({ text: String(text), x, y, maxWidth }); },
    fillStyle: "", strokeStyle: "", lineWidth: 1, font: "", textAlign: "",
  };
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  window.HTMLCanvasElement.prototype.toDataURL = () => "data:image/png;base64,probe";
  window.HTMLCanvasElement.prototype.getBoundingClientRect = function rect() {
    return { left: 0, top: 0, width: 800, height: 520, right: 800, bottom: 520 };
  };
  const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "error" });
  try {
    const React = await import("react");
    const { act } = React;
    const { createRoot } = await import("react-dom/client");
    const { default: Viz } = await vite.ssrLoadModule("/src/components/Viz.jsx");
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const record = (id, vertices) => ({ id, vertices, time: null, weight: 1, attributes: {} });
    let props = {
      hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])],
      vizLimit: 200, setVizLimit() {}, algoHighlight: null, componentColors: new Map(),
      controlledLayout: "circular", graphVersion: 0,
    };
    const render = async patch => {
      props = { ...props, ...patch };
      await act(async () => { root.render(React.createElement(Viz, props)); });
      flush();
    };
    const flush = () => {
      for (let i = 0; i < 4 && rafCallbacks.size; i += 1) {
        const [id, cb] = rafCallbacks.entries().next().value;
        rafCallbacks.delete(id); cb(performance.now());
      }
    };
    const text = () => document.body.textContent.replace(/\s+/g, " ");
    const canvas = () => document.querySelector("canvas");
    const mouse = async (type, x, y, buttons = 0) => {
      await act(async () => {
        canvas().dispatchEvent(new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, buttons }));
      });
      flush();
    };
    const radio = (name, value) => document.querySelector(`input[name="${name}"][value="${value}"]`);
    const clickRadio = async (name, value) => { await act(async () => { radio(name, value).click(); }); flush(); };

    await render({});
    // Bipartite: hover inside drawn circle, miss outside it.
    await clickRadio("viz-representation", "bipartite");
    const bipLayout = bipartiteLayout({ vertices: ["a", "b", "c", "d"], hyperedges: props.hyperedges, width: 800, height: 520 });
    const nodeA = bipLayout.vertexNodes.find(n => n.id === "a");
    await mouse("mousemove", nodeA.x + 7, nodeA.y);
    assert.match(text(), /degree \(complete graph\): 1/, "bipartite hover inside drawn circle shows tooltip");
    await mouse("mousemove", nodeA.x + 20, nodeA.y);
    assert.doesNotMatch(text(), /degree \(complete graph\): 1 in/, "outside drawn circle: no hover tooltip");
    // Click selects; emphasized radius then governs hover.
    await mouse("mousedown", nodeA.x, nodeA.y, 1);
    assert.match(text(), /Selecteda/);
    await mouse("mousemove", nodeA.x + 11.5, nodeA.y);
    assert.match(text(), /degree \(complete graph\): 1/, "selected (emphasized) radius governs hover");
    // Representation switch clears stale hover/tooltip, preserves selection.
    await clickRadio("viz-representation", "matrix");
    assert.doesNotMatch(text(), /degree \(complete graph\): 1 in/, "stale tooltip cleared on representation switch");
    assert.match(text(), /Selecteda/, "intentional selection preserved across representation switch");
    // Matrix controls: vertex encodings disabled + explained, legend honest.
    assert.equal(radio("viz-color-mode", "degree").disabled, true, "matrix disables vertex degree color");
    assert.equal(radio("viz-color-mode", "component").disabled, true, "matrix disables algorithm-result vertex color");
    const sizeBox = [...document.querySelectorAll('input[type="checkbox"]')]
      .find(el => el.closest("label")?.textContent.includes("Size by degree"));
    assert.equal(sizeBox.disabled, true, "matrix disables size-by-degree");
    assert.match(text(), /vertex color and size encodings are not shown in Matrix/);
    assert.doesNotMatch(text(), /log scale/, "matrix legend does not advertise degree scale");
    assert.match(text(), /Co-membership projection lines are available in Tubes only/);
    const reheatBtn = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "reheat");
    assert.equal(reheatBtn.disabled, true, "reheat disabled in exact representation");
    // Matrix exact rects recorded from canvas are contained in cells.
    probe.fillRects.length = 0; probe.texts.length = 0;
    await render({ hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])] });
    const matLayout = matrixLayout({ vertices: ["a", "b", "c", "d"], hyperedges: props.hyperedges, width: 800, height: 520 });
    const cellRects = probe.fillRects.filter(r => !String(r.fillStyle).startsWith("rgba(200"));
    assert.ok(cellRects.length >= 5, "member cells drawn");
    for (const rect of cellRects) {
      const contained = matLayout.cells.some(cell => rect.x >= cell.x - 1e-9 && rect.y >= cell.y - 1e-9
        && rect.x + rect.width <= cell.x + cell.width + 1e-9
        && rect.y + rect.height <= cell.y + cell.height + 1e-9);
      assert.ok(contained, `cell rect ${JSON.stringify(rect)} contained in a member cell`);
    }
    assert.ok(probe.texts.some(t => t.text === "h0"), "exact mode axis labels drawn");
    // Hover cell, ordering change clears it; hover again, pointer-leave clears.
    const cellCenter = (layout, vertexId, hyperedgeId) => {
      const row = layout.rows.findIndex(r => String(r.id) === String(layout.transposed ? hyperedgeId : vertexId));
      const col = layout.cols.findIndex(c => String(c.id) === String(layout.transposed ? vertexId : hyperedgeId));
      return { x: layout.originX + (col + 0.5) * layout.cellSize, y: layout.originY + (row + 0.5) * layout.cellSize };
    };
    let center = cellCenter(matLayout, "a", "h0");
    await mouse("mousemove", center.x, center.y);
    assert.match(text(), /a × h0/, "matrix hover identifies cell");
    const orderSelect = document.querySelector('select[aria-label="Exact view ordering"]');
    await act(async () => {
      orderSelect.value = "name";
      orderSelect.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
    flush();
    assert.doesNotMatch(text(), /a × h0/, "ordering change clears stale hover");
    const nameLayout = matrixLayout({ vertices: ["a", "b", "c", "d"], hyperedges: props.hyperedges, width: 800, height: 520, order: "name" });
    center = cellCenter(nameLayout, "a", "h0");
    await mouse("mousemove", center.x, center.y);
    assert.match(text(), /a × h0/);
    await act(async () => { canvas().dispatchEvent(new window.MouseEvent("mouseout", { bubbles: true })); });
    flush();
    assert.doesNotMatch(text(), /a × h0/, "pointer departure clears hover cell/tooltip");
    // Click cell selects hyperedge; preview-boundary shrink clears selection.
    await mouse("mousedown", center.x, center.y, 1);
    assert.match(text(), /Selectedh0/, "matrix click selects hyperedge");
    await render({ vizLimit: 1 });
    assert.match(text(), /Selectedh0/, "selection still displayed at limit 1");
    await render({ hyperedges: [record("h9", ["x", "y"])], graphVersion: 1, vizLimit: 200 });
    assert.doesNotMatch(text(), /Selected/, "graph replacement clears selection and transient state");
    // Search + list selection in exact view.
    const searchInput = document.querySelector('input[aria-label="Search hyperedge"]');
    const setInput = async (el, value) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
      await act(async () => { setter.call(el, value); el.dispatchEvent(new window.Event("input", { bubbles: true })); });
      flush();
    };
    await setInput(searchInput, "h9");
    assert.match(text(), /Found 1: h9/, "hyperedge search works in matrix");
    await setInput(searchInput, "");
    // Algorithm traversal limitation notice in exact view.
    await render({ algoHighlight: { edgesUsed: [{ from: "x", to: "y" }], visitedVertices: new Set(["x"]) } });
    assert.match(text(), /traversal highlight is drawn in Tubes only/);
    await render({ algoHighlight: null });
    // Update-preview semantics are representation-specific.
    await render({
      hyperedges: [record("h0", ["a", "b"]), record("h1", ["b", "c"])],
      graphVersion: 2,
      updateSemantics: new Map([["h0", "deleted"], ["h1", "inserted"]]),
    });
    assert.match(text(), /cells carry hyperedge update-state colors/);
    assert.doesNotMatch(text(), /Deleted tubes retain/);
    assert.equal(radio("viz-color-mode", "degree").disabled, true);
    await render({ updateSemantics: null, graphVersion: 3 });
    // Density mode: caption, label suppression, aggregate blocks, no click-select.
    const dense = Array.from({ length: 60 }, (_, i) => record(`d${i}`,
      Array.from({ length: 10 }, (_, j) => `v${(i * 10 + j) % 300}`)));
    probe.fillRects.length = 0; probe.texts.length = 0;
    await render({ hyperedges: dense, graphVersion: 4 });
    assert.match(text(), /density view: individual membership not resolvable at this size/);
    assert.match(text(), /aggregated into neutral density blocks/);
    assert.match(text(), /darker = larger proportion of the block/);
    assert.ok(probe.fillRects.some(r => String(r.fillStyle).startsWith("rgba(71,85,105")),
      "density blocks drawn");
    assert.ok(!probe.texts.some(t => /^v\d+$/.test(t.text) || /^d\d+$/.test(t.text)),
      "density mode suppresses axis labels on canvas");
    await mouse("mousedown", 400, 260, 1);
    assert.doesNotMatch(text(), /Selectedd/, "density click does not select an unresolvable hyperedge");
    await mouse("mousemove", 400, 260);
    assert.match(text(), /Density view/, "density hover reports aggregate, not a cell claim");
    // Reset clears transient state.
    const resetBtn = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "reset");
    const clickReset = async () => { await act(async () => { resetBtn.click(); }); flush(); };
    await clickReset();
    assert.doesNotMatch(text(), /individual membership not resolvable at this size displayed memberships in this block/);

    // --- V2-R01/R03/R04 DOM: zoom transitions, density semantics, pan -------
    const wheel = async (deltaY, x = 400, y = 260) => {
      await act(async () => {
        canvas().dispatchEvent(new window.WheelEvent("wheel",
          { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY }));
      });
      flush();
    };
    const listClick = async exactText => {
      const entry = [...document.querySelectorAll("div")].find(el => el.textContent === exactText);
      assert.ok(entry, `list entry ${exactText} present`);
      await act(async () => { entry.click(); });
      flush();
    };
    const denseVertsList = Array.from({ length: 300 }, (_, i) => `v${i}`);
    const denseLayout = matrixLayout({ vertices: denseVertsList, hyperedges: dense, width: 800, height: 520, order: "name" });
    assert.equal(matrixRenderMode(denseLayout.cellSize, 1), "density");
    await render({ hyperedges: dense, graphVersion: 5 });
    const occupiedBlock = matrixDensityBlocks(denseLayout, 4, 1)[0];
    const occupiedPoint = { x: occupiedBlock.x + occupiedBlock.width / 2, y: occupiedBlock.y + occupiedBlock.height / 2 };
    await mouse("mousemove", occupiedPoint.x, occupiedPoint.y);
    assert.match(text(), /of \d+ cells in this block occupied \(\d+%\)/,
      "density hover reports occupied proportion of actual block capacity");
    assert.match(text(), /aggregate only: no individual membership or update state in density mode/);
    assert.doesNotMatch(text(), /× d\d+/, "density hover makes no individual cell claim");
    await listClick("d010v");
    assert.match(text(), /Selectedd0/);
    await mouse("mousedown", occupiedPoint.x, occupiedPoint.y, 1);
    assert.match(text(), /Selectedd0/, "density click neither selects arbitrarily nor clears selection");
    await mouse("mouseup", occupiedPoint.x, occupiedPoint.y, 0);
    // Zoom in: effective cell 1.44 * e^0.8 > 2 CSS px -> exact mode.
    const zoomInScale = Math.exp(0.8);
    assert.equal(matrixRenderMode(denseLayout.cellSize, zoomInScale), "exact");
    await wheel(-800);
    assert.match(text(), /filled cell = displayed incidence/, "zoom in restores exact matrix");
    assert.doesNotMatch(text(), /density view: individual membership not resolvable/);
    const zoomTransform = { x: 400 - 400 * zoomInScale, y: 260 - 260 * zoomInScale, s: zoomInScale };
    const cellScreen = (layout, vertexId, hyperedgeId, transform) => {
      const c = cellCenter(layout, vertexId, hyperedgeId);
      return { x: transform.x + c.x * transform.s, y: transform.y + c.y * transform.s };
    };
    const centreCell = denseLayout.cells.reduce((best, cell) => {
      const d = Math.hypot(cell.x + cell.width / 2 - 400, cell.y + cell.height / 2 - 260);
      return !best || d < best.d ? { cell, d } : best;
    }, null).cell;
    let point = cellScreen(denseLayout, centreCell.vertexId, centreCell.hyperedgeId, zoomTransform);
    await mouse("mousemove", point.x, point.y);
    assert.ok(text().includes(`${centreCell.vertexId} × ${centreCell.hyperedgeId}`),
      "exact hover after zoom-in identifies the cell");
    assert.match(text(), /displayed member: yes/);
    await mouse("mousedown", point.x, point.y, 1);
    assert.ok(text().includes(`Selected${centreCell.hyperedgeId}`),
      "exact click after zoom-in selects that hyperedge");
    await mouse("mouseup", point.x, point.y, 0);
    // Zoom back out past the threshold: density again, exact tooltip gone.
    await wheel(1600);
    assert.match(text(), /density view: individual membership not resolvable at this size/,
      "zoom out demotes exact matrix to density");
    assert.ok(!text().includes(`${centreCell.vertexId} × ${centreCell.hyperedgeId}`), "exact cell tooltip does not survive demotion");
    await mouse("mousemove", 400, 260);
    assert.match(text(), /Density view/);
    await mouse("mousedown", 400, 260, 1);
    assert.ok(text().includes(`Selected${centreCell.hyperedgeId}`), "density click preserves prior selection");
    // Pan in density mode, then hover the panned aggregate.
    await mouse("mousemove", 460, 310, 1);
    await mouse("mouseup", 460, 310, 0);
    await mouse("mousemove", 460, 310, 0);
    assert.match(text(), /Density view/, "density hover follows pan");
    await clickReset();
    assert.match(text(), /100%/);

    // Exact matrix zoomed out demotes to density. Zoom scale is clamped
    // to [0.1, 8], so use 12px cells: exact at 100%, 1.2 CSS px at 10%.
    const sparseVerts = Array.from({ length: 36 }, (_, i) => `v${i}`);
    await render({
      hyperedges: [record("h0", sparseVerts.slice(0, 18)), record("h1", sparseVerts.slice(18))],
      graphVersion: 6,
    });
    const sparseLayout = matrixLayout({ vertices: sparseVerts, hyperedges: props.hyperedges, width: 800, height: 520, order: "name" });
    assert.equal(matrixRenderMode(sparseLayout.cellSize, 1), "exact");
    assert.equal(matrixRenderMode(sparseLayout.cellSize, 0.1), "density");
    const sparseCenter = cellCenter(sparseLayout, "v0", "h0");
    await mouse("mousemove", sparseCenter.x, sparseCenter.y);
    assert.match(text(), /v0 × h0/);
    await wheel(5000); // clamped at 10% zoom
    assert.match(text(), /10%/);
    assert.match(text(), /density view: individual membership not resolvable/,
      "exact matrix demotes under zoom-out");
    assert.doesNotMatch(text(), /v0 × h0/);
    await clickReset();
    await render({ hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])] });
    const smallLayout = matrixLayout({ vertices: ["a", "b", "c", "d"], hyperedges: props.hyperedges, width: 800, height: 520, order: "name" });
    center = cellCenter(smallLayout, "a", "h0");
    // Pan exact matrix from outside the grid; hover follows the transform.
    await mouse("mousedown", 10, 10, 1);
    await mouse("mousemove", 60, 50, 1);
    await mouse("mouseup", 60, 50, 0);
    await mouse("mousemove", center.x + 50, center.y + 40, 0);
    assert.match(text(), /a × h0/, "exact hover follows pan transform");
    // Gesture termination: buttons=0 move ends the pan; further moves do
    // not keep panning. Same for window blur.
    await mouse("mousedown", 10, 10, 1);
    await mouse("mousemove", 110, 90, 0);
    await mouse("mousemove", 210, 190, 1);
    await mouse("mousemove", center.x + 50, center.y + 40, 0);
    assert.match(text(), /a × h0/, "pan terminated by buttons=0 move does not resume");
    await mouse("mousedown", 10, 10, 1);
    await act(async () => { window.dispatchEvent(new window.Event("blur")); });
    flush();
    await mouse("mousemove", 160, 140, 1);
    await mouse("mousemove", center.x + 50, center.y + 40, 0);
    assert.match(text(), /a × h0/, "pan terminated by blur does not resume");
    await clickReset();

    // Same-version replacement clears hover; selection validity enforced.
    await mouse("mousemove", center.x, center.y);
    assert.match(text(), /a × h0/);
    await render({ hyperedges: [record("h0", ["a", "b"]), record("h2", ["b", "c"])] }); // graphVersion unchanged
    assert.doesNotMatch(text(), /a × h0/, "same-version replacement clears stale hover/tooltip");
    await mouse("mousedown", center.x, center.y, 1);
    assert.match(text(), /Selectedh0/);
    await render({ hyperedges: [record("h9", ["x", "y"])] }); // same version, h0 gone
    assert.doesNotMatch(text(), /Selected/, "selection cleared when entity leaves display (same version)");
    // Workspace-restoration style replacement: controlled view/layout/search
    // plus a fresh graph at the same version leaves no stale state.
    await render({
      hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])],
      controlledViewMode: "hypergraph", controlledLayout: "grid", controlledSearch: "",
    });
    assert.doesNotMatch(text(), /Selected/);
    await mouse("mousemove", center.x, center.y);
    assert.match(text(), /a × h0/, "hover works after workspace restoration");

    // Update-preview semantics: unavailable in density, exact in exact mode.
    probe.fillRects.length = 0;
    await render({
      hyperedges: dense, graphVersion: 7,
      updateSemantics: new Map([["d0", "deleted"], ["d1", "inserted"]]),
    });
    assert.match(text(), /update-state colors, hyperedge identity and individual membership are unavailable in density mode/);
    assert.match(text(), /no added\/removed state is shown/);
    assert.doesNotMatch(text(), /cells carry hyperedge update-state colors/);
    assert.ok(probe.fillRects.some(r => String(r.fillStyle).startsWith("rgba(71,85,105")),
      "density update preview still uses neutral palette");
    await mouse("mousemove", 400, 260);
    assert.match(text(), /aggregate only: no individual membership or update state/);
    await render({
      hyperedges: [record("h0", ["a", "b"]), record("h1", ["b", "c"])],
      graphVersion: 8,
      updateSemantics: new Map([["h0", "deleted"], ["h1", "inserted"]]),
    });
    assert.match(text(), /cells carry hyperedge update-state colors/,
      "exact update-preview behavior preserved");
    assert.match(text(), /\[deleted\]/);

    // Algorithm-result + degree encodings in bipartite; V1 tubes preserved.
    await render({
      hyperedges: [record("h0", ["a", "b", "c"]), record("h1", ["c", "d"])],
      graphVersion: 9, updateSemantics: null,
      componentColors: new Map([["a", "#aa0000"], ["b", "#00aa00"], ["c", "#aa0000"], ["d", "#0000aa"]]),
    });
    await clickRadio("viz-representation", "bipartite");
    assert.equal(radio("viz-color-mode", "component").disabled, false);
    await clickRadio("viz-color-mode", "component");
    assert.match(text(), /displayed result color 1 of 3 distinct/,
      "algorithm-result legend in bipartite exact view");
    await clickRadio("viz-color-mode", "degree");
    assert.match(text(), /vertex degree in complete graph \(log scale\)/);
    const sizeBox2 = [...document.querySelectorAll('input[type="checkbox"]')]
      .find(el => el.closest("label")?.textContent.includes("Size by degree"));
    await act(async () => { sizeBox2.click(); });
    flush();
    assert.match(text(), /dot size ∝ √degree/);
    await clickRadio("viz-representation", "tubes");
    assert.match(text(), /Each tube connects the displayed member vertices/,
      "V1 tube representation preserved");
    assert.match(text(), /Co-membership projection lines \(derived, not hyperedges\)/);

    // Partial preview + transposed exact matrix.
    await clickRadio("viz-representation", "matrix");
    const bigMembers = Array.from({ length: 1100 }, (_, i) => `w${i}`);
    await render({ hyperedges: [record("big", bigMembers)], graphVersion: 10, componentColors: new Map() });
    await listClick("big1000v");
    assert.match(text(), /partially displayed: 1000 of 1100 members/,
      "partial preview reported honestly at bounded budget");
    const transposedEdges = Array.from({ length: 10 }, (_, i) => record(`e${i}`, ["a", "b"]));
    await render({ hyperedges: transposedEdges, graphVersion: 11 });
    assert.match(text(), /transposed because displayed hyperedges outnumber displayed vertices/);
    const transposedLayout = matrixLayout({ vertices: ["a", "b"], hyperedges: transposedEdges, width: 800, height: 520, order: "name" });
    const tCenter = cellCenter(transposedLayout, "b", "e0");
    await mouse("mousemove", tCenter.x, tCenter.y);
    assert.match(text(), /b × e0/);
    assert.match(text(), /displayed member: yes/);
    await act(async () => { root.unmount(); });
  } finally {
    await vite.close();
    window.close();
  }
  console.log("CANDY Viz V2 DOM/canvas integration passed.");
}
