export function computeHyperedgeBounds(memberNodes, padding = 28) {
  if (!memberNodes.length) return null;
  const cx = memberNodes.reduce((sum, point) => sum + point.x, 0) / memberNodes.length;
  const cy = memberNodes.reduce((sum, point) => sum + point.y, 0) / memberNodes.length;
  const rx = Math.max(padding, max(memberNodes.map(point => Math.abs(point.x - cx))) + padding);
  const ry = Math.max(padding, max(memberNodes.map(point => Math.abs(point.y - cy))) + padding);
  return { cx, cy, rx, ry };
}

export function hitNode(nodes, x, y, { zoom = 1, radius = 18, radiusForNode = null } = {}) {
  let best = null;
  let bestDistance = Infinity;
  for (const current of nodes.values()) {
    const distance = Math.hypot(current.x - x, current.y - y);
    // Viz V1 size-by-degree: the drawn radius is in world units, so the hit
    // threshold must never shrink below it at high zoom; the screen-space
    // tolerance (radius/zoom) only ever widens it at low zoom. Without
    // radiusForNode the legacy radius/zoom behaviour is preserved exactly.
    const threshold = radiusForNode
      ? Math.max(radiusForNode(current), radius / Math.max(zoom, 0.0001))
      : radius / Math.max(zoom, 0.0001);
    if (distance <= threshold && distance < bestDistance) {
      best = current;
      bestDistance = distance;
    }
  }
  return best;
}

/** Nearest perimeter wins; equal distances prefer the smaller ring, then canonical display order. */
export function hitHyperedgeRing(hyperedges, nodes, x, y, { zoom = 1, tolerance = 8 } = {}) {
  const worldTolerance = tolerance / Math.max(zoom, 0.0001);
  const candidates = [];
  hyperedges.forEach((hyperedge, index) => {
    const points = hyperedge.vertices.map(vertex => nodes.get(String(vertex))).filter(Boolean);
    const bounds = computeHyperedgeBounds(points);
    if (!bounds) return;
    const normalizedRadius = Math.hypot((x - bounds.cx) / bounds.rx, (y - bounds.cy) / bounds.ry);
    const perimeterDistance = Math.abs(normalizedRadius - 1) * Math.min(bounds.rx, bounds.ry);
    if (perimeterDistance <= worldTolerance) {
      candidates.push({ hyperedge, bounds, perimeterDistance, size: bounds.rx + bounds.ry, index });
    }
  });
  candidates.sort((left, right) => left.perimeterDistance - right.perimeterDistance
    || left.size - right.size
    || left.index - right.index);
  return candidates[0] ?? null;
}

function max(values) {
  let result = -Infinity;
  for (const value of values) if (value > result) result = value;
  return result;
}

// ---------------------------------------------------------------------------
// Viz V1: deterministic tube glyph + pure encoding helpers.
// All functions here are pure: same input => same output, no DOM, no time,
// no randomness. Vertex identity is the canonical string form of the ID.
// ---------------------------------------------------------------------------

/** Half-width (world units at zoom 1) of the hyperedge tube stroke. */
export const TUBE_RADIUS = 11;

/** Neutral color for hyperedges beyond the identity palette (never cycled). */
export const UNCOLORED_HYPEREDGE = "#9AA3AD";

function compareCanonicalIds(left, right) {
  const a = String(left), b = String(right);
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Deterministic minimum spanning tree over member positions (dense Prim, O(k^2)).
 * Start vertex: smallest canonical ID. Each step picks the cheapest edge from
 * the tree to outside it; ties break by (distance, fromId, toId) in canonical
 * ID order, so the result depends only on member IDs + positions.
 * Duplicate member IDs collapse to their first occurrence.
 * Returns null for no members; size-1 => no segments (disc), size-2 => one
 * segment (capsule). Segments carry IDs plus endpoint coordinates.
 */
export function computeHyperedgeTube(memberNodes) {
  const byId = new Map();
  for (const node of memberNodes ?? []) {
    if (!node) continue;
    const id = String(node.id);
    if (!byId.has(id)) byId.set(id, { id, x: node.x, y: node.y });
  }
  const members = [...byId.values()].sort((a, b) => compareCanonicalIds(a.id, b.id));
  if (!members.length) return null;
  const segments = [];
  if (members.length > 1) {
    // Dense Prim, O(k^2): each unvisited member keeps its best connection
    // to the tree (minimum by distance, then canonical fromId). Selection
    // each step is the global minimum by (distance, fromId, toId) — exactly
    // the semantics of rescanning every cross-cut pair, without the O(k^3).
    const inTree = new Set([members[0].id]);
    const bestFor = new Map(); // toId -> { from, distance }
    const relaxFrom = from => {
      for (const to of members) {
        if (inTree.has(to.id)) continue;
        const distance = Math.hypot(from.x - to.x, from.y - to.y);
        const current = bestFor.get(to.id);
        if (!current
          || distance < current.distance
          || (distance === current.distance && compareCanonicalIds(from.id, current.from.id) < 0)) {
          bestFor.set(to.id, { from, distance });
        }
      }
    };
    relaxFrom(members[0]);
    while (inTree.size < members.length) {
      let best = null;
      for (const to of members) {
        if (inTree.has(to.id)) continue;
        const candidate = bestFor.get(to.id);
        if (!best
          || candidate.distance < best.distance
          || (candidate.distance === best.distance
            && (compareCanonicalIds(candidate.from.id, best.from.id) < 0
              || (candidate.from.id === best.from.id && compareCanonicalIds(to.id, best.to.id) < 0)))) {
          best = { from: candidate.from, to, distance: candidate.distance };
        }
      }
      segments.push({
        fromId: best.from.id, toId: best.to.id,
        ax: best.from.x, ay: best.from.y, bx: best.to.x, by: best.to.y,
      });
      inTree.add(best.to.id);
      bestFor.delete(best.to.id);
      relaxFrom(best.to);
    }
  }
  const anchor = tubeLabelAnchor(segments, members);
  return { memberIds: members.map(m => m.id), members, segments, anchor, radius: TUBE_RADIUS };
}

/**
 * Label anchor lies ON the tube: midpoint of the longest MST segment
 * (deterministic: first longest in segment order), offset perpendicular
 * to that segment toward the upper side. A centroid anchor detaches the
 * label from spread hyperedges into empty space.
 */
export function tubeLabelAnchor(segments, members) {
  if (!segments.length) {
    return { x: members[0].x, y: members[0].y - TUBE_RADIUS - 6 };
  }
  let longest = segments[0];
  let longestLength = Math.hypot(longest.bx - longest.ax, longest.by - longest.ay);
  for (const segment of segments.slice(1)) {
    const length = Math.hypot(segment.bx - segment.ax, segment.by - segment.ay);
    if (length > longestLength) { longest = segment; longestLength = length; }
  }
  const mx = (longest.ax + longest.bx) / 2;
  const my = (longest.ay + longest.by) / 2;
  if (longestLength === 0) return { x: mx, y: my - TUBE_RADIUS - 6 };
  let nx = -(longest.by - longest.ay) / longestLength;
  let ny = (longest.bx - longest.ax) / longestLength;
  if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  return { x: mx + nx * (TUBE_RADIUS + 6), y: my + ny * (TUBE_RADIUS + 6) };
}

/**
 * Structured, unambiguous tube-cache identity: JSON of sorted
 * [canonicalId, roundedX, roundedY] triples (4px grid, matching the
 * topology-hysteresis rounding). IDs may contain any separator characters
 * (control chars, |, ;, commas) without colliding, coordinates stay associated
 * with their vertex, and input order does not matter. Duplicate IDs keep
 * their first occurrence, matching computeHyperedgeTube.
 */
export function tubeCacheKey(memberNodes) {
  const byId = new Map();
  for (const node of memberNodes ?? []) {
    if (!node) continue;
    const id = String(node.id);
    if (!byId.has(id)) byId.set(id, [id, Math.round(node.x / 4), Math.round(node.y / 4)]);
  }
  return JSON.stringify([...byId.values()].sort((a, b) => compareCanonicalIds(a[0], b[0])));
}

/**
 * Same tube topology (memberIds + segment endpoint IDs) with endpoint
 * coordinates and label anchor refreshed to current member positions, so
 * rendering and hit-testing share one geometric representation even when
 * the topology came from the rounded-position cache.
 */
export function refreshTubePositions(tube, memberNodes) {
  if (!tube) return null;
  const byId = new Map();
  for (const node of memberNodes ?? []) {
    if (!node) continue;
    const id = String(node.id);
    if (!byId.has(id)) byId.set(id, { id, x: node.x, y: node.y });
  }
  const members = tube.memberIds.map(id => byId.get(id)).filter(Boolean);
  if (members.length !== tube.memberIds.length) return tube;
  const segments = tube.segments.map(segment => {
    const a = byId.get(segment.fromId);
    const b = byId.get(segment.toId);
    return { ...segment, ax: a.x, ay: a.y, bx: b.x, by: b.y };
  });
  return { ...tube, members, segments, anchor: tubeLabelAnchor(segments, members) };
}

/**
 * Displayed-vs-total membership for one hyperedge under a bounded preview.
 * Counts distinct canonical IDs on both sides.
 */
export function partialDisplayInfo(displayedVertices, fullVertices) {
  const displayed = new Set((displayedVertices ?? []).map(String)).size;
  const total = new Set((fullVertices ?? []).map(String)).size;
  return { displayed, total, partial: displayed < total };
}

/** Min/max over ALL values of a degree map (complete graph), {0,0} if empty. */
export function degreeEndpoints(degreeMap) {
  let min = Infinity, max = -Infinity;
  for (const value of degreeMap?.values() ?? []) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return max === -Infinity ? { min: 0, max: 0 } : { min, max };
}

export function distancePointToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / lengthSq));
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

/** Distance from a point to the tube centreline (disc centre for size-1). */
export function distanceToTube(x, y, tube) {
  if (!tube) return Infinity;
  if (!tube.segments.length) {
    const only = tube.members[0];
    return Math.hypot(x - only.x, y - only.y);
  }
  let best = Infinity;
  for (const segment of tube.segments) {
    best = Math.min(best, distancePointToSegment(x, y, segment.ax, segment.ay, segment.bx, segment.by));
  }
  return best;
}

/**
 * Nearest tube wins; equal distances prefer fewer members, then display order.
 * A hit requires distance <= tubeRadius + tolerance/zoom (world units).
 */
export function hitHyperedgeTube(hyperedges, nodes, x, y, {
  zoom = 1, tolerance = 8, tubeRadius = TUBE_RADIUS,
  tubeForHyperedge = null, radiusForHyperedge = null,
} = {}) {
  const candidates = [];
  (hyperedges ?? []).forEach((hyperedge, index) => {
    const points = (hyperedge.vertices ?? []).map(vertex => nodes.get(String(vertex))).filter(Boolean);
    // Callers may supply the exact rendered tube (shared cache/topology) and
    // the exact drawn radius (selected/hovered tubes are thicker); defaults
    // preserve the original compute-fresh behaviour.
    const tube = tubeForHyperedge ? tubeForHyperedge(hyperedge, points) : computeHyperedgeTube(points);
    if (!tube) return;
    const drawnRadius = radiusForHyperedge ? radiusForHyperedge(hyperedge) : tubeRadius;
    const threshold = drawnRadius + tolerance / Math.max(zoom, 0.0001);
    const distance = distanceToTube(x, y, tube);
    if (distance <= threshold) {
      candidates.push({ hyperedge, tube, distance, size: tube.memberIds.length, index });
    }
  });
  candidates.sort((left, right) => left.distance - right.distance
    || left.size - right.size
    || left.index - right.index);
  return candidates[0] ?? null;
}

/**
 * Exact vertex degree: number of hyperedges containing the vertex, counted
 * over the hyperedges given. Callers pass the COMPLETE graph, not a bounded
 * preview, so displayed degrees never understate the truth. A vertex listed
 * twice in one hyperedge counts once for that hyperedge.
 */
export function computeVertexDegrees(hyperedges) {
  const degrees = new Map();
  for (const hyperedge of hyperedges ?? []) {
    const seen = new Set();
    for (const vertex of hyperedge.vertices ?? []) {
      const id = String(vertex);
      if (seen.has(id)) continue;
      seen.add(id);
      degrees.set(id, (degrees.get(id) ?? 0) + 1);
    }
  }
  return degrees;
}

/**
 * Identity colors in display order: first palette.length hyperedges get
 * palette colors; the rest get the neutral uncolored value. Colors are
 * NEVER cycled, so a shared color always means the same hyperedge.
 */
export function assignIdentityColors(count, palette, uncolored = UNCOLORED_HYPEREDGE) {
  return Array.from({ length: Math.max(0, count) }, (_, index) =>
    index < palette.length ? palette[index] : uncolored);
}

/**
 * Legend entries matching the colors actually drawn. When update-preview
 * semantics are supplied (Map or plain object keyed by hyperedge ID, plus
 * their colors), an entry's swatch is the semantic override color and the
 * entry carries the semantic name for annotation.
 */
export function buildIdentityLegend(hyperedges, palette, uncolored = UNCOLORED_HYPEREDGE, semantics = null, semanticColors = null) {
  const list = hyperedges ?? [];
  const colors = assignIdentityColors(list.length, palette, uncolored);
  const semanticOf = hyperedge => semantics?.get ? semantics.get(hyperedge.id) : semantics?.[hyperedge.id];
  const entries = list.slice(0, palette.length).map((hyperedge, index) => {
    const semantic = semanticOf(hyperedge) ?? null;
    return {
      id: hyperedge.id,
      color: (semantic && semanticColors?.[semantic]) || colors[index],
      semantic,
    };
  });
  return { entries, additionalCount: Math.max(0, list.length - palette.length), uncolored };
}

/** Position of a degree on the log scale, in [0, 1]. */
export function logDegreeT(degree, minDegree, maxDegree) {
  if (!(maxDegree > minDegree)) return 0.5;
  const t = (Math.log1p(Math.max(0, degree)) - Math.log1p(Math.max(0, minDegree)))
    / (Math.log1p(maxDegree) - Math.log1p(Math.max(0, minDegree)));
  return Math.min(1, Math.max(0, t));
}

const DEGREE_LIGHT = [220, 233, 245];
const DEGREE_DARK = [29, 78, 121];

/** Sequential single-hue degree color on a log scale (stated in the legend). */
export function degreeColor(degree, minDegree, maxDegree) {
  const t = logDegreeT(degree, minDegree, maxDegree);
  const channel = index => Math.round(DEGREE_LIGHT[index] + (DEGREE_DARK[index] - DEGREE_LIGHT[index]) * t)
    .toString(16).padStart(2, "0");
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Node radius for size-by-degree: sqrt scale, clamped to [6, 18]. Degree 1 => 8. */
export function vertexRadiusForDegree(degree) {
  return Math.min(18, Math.max(6, 5 + 3 * Math.sqrt(Math.max(0, degree))));
}

/** Zoom at/above which vertex labels are shown without selection/hover/search. */
export function vertexLabelZoomThreshold(vertexCount) {
  if (vertexCount <= 60) return 0;
  if (vertexCount <= 200) return 1;
  return 1.5;
}

export function shouldShowVertexLabel({ zoom = 1, vertexCount = 0, emphasized = false } = {}) {
  return emphasized || zoom >= vertexLabelZoomThreshold(vertexCount);
}

// ---------------------------------------------------------------------------
// Viz V2: exact incidence representations (bipartite + matrix).
// Pure deterministic helpers over the DISPLAYED (bounded preview) hyperedges.
// Ordering uses displayed incidence counts, labelled as such in the UI:
// "degree/size" ordering never claims complete-graph degree.
// ---------------------------------------------------------------------------

export const EXACT_ORDER_MODES = Object.freeze(["source", "degree", "name"]);

/** Displayed incidence count per vertex over the displayed hyperedges. */
export function displayedVertexDegrees(hyperedges) {
  const degrees = new Map();
  for (const hyperedge of hyperedges ?? []) {
    for (const vertex of new Set((hyperedge.vertices ?? []).map(String))) {
      degrees.set(vertex, (degrees.get(vertex) ?? 0) + 1);
    }
  }
  return degrees;
}

/**
 * Order displayed vertices. Modes: "source" (input order), "degree"
 * (displayed degree desc, canonical ID tie-break), "name" (canonical ID).
 * Returns [{ id, displayedDegree, sourceIndex }]; input is not mutated.
 */
export function orderDisplayedVertices(vertices, hyperedges, order = "source") {
  const degrees = displayedVertexDegrees(hyperedges);
  const entries = (vertices ?? []).map((id, sourceIndex) => ({
    id, displayedDegree: degrees.get(String(id)) ?? 0, sourceIndex,
  }));
  if (order === "degree") {
    entries.sort((a, b) => b.displayedDegree - a.displayedDegree
      || compareCanonicalIds(a.id, b.id));
  } else if (order === "name") {
    entries.sort((a, b) => compareCanonicalIds(a.id, b.id));
  }
  return entries;
}

/**
 * Order displayed hyperedges. Modes: "source", "degree" (displayed size
 * desc, canonical ID tie-break), "name". Returns
 * [{ hyperedge, id, displayedSize, sourceIndex }]; input is not mutated.
 */
export function orderDisplayedHyperedges(hyperedges, order = "source") {
  const entries = (hyperedges ?? []).map((hyperedge, sourceIndex) => ({
    hyperedge,
    id: hyperedge.id,
    displayedSize: new Set((hyperedge.vertices ?? []).map(String)).size,
    sourceIndex,
  }));
  if (order === "degree") {
    entries.sort((a, b) => b.displayedSize - a.displayedSize
      || compareCanonicalIds(a.id, b.id));
  } else if (order === "name") {
    entries.sort((a, b) => compareCanonicalIds(a.id, b.id));
  }
  return entries;
}

/** Show every nth label so labelled rows are at least minRowPx apart. */
export function labelStepFor(count, availablePx, minRowPx = 14) {
  if (count <= 1) return 1;
  const slots = Math.max(1, Math.floor(Math.max(0, availablePx) / Math.max(1, minRowPx)));
  return Math.max(1, Math.ceil(count / slots));
}

// Reserved bands: column headers at the top, HTML caption overlay at the
// bottom. Node rows (and their labels) stay inside [top, bottom].
export const BIPARTITE_TOP_RESERVE = 36;
export const BIPARTITE_BOTTOM_RESERVE = 34;

function spreadY(count, height) {
  if (count <= 0) return [];
  const top = BIPARTITE_TOP_RESERVE;
  const bottom = Math.max(top, height - BIPARTITE_BOTTOM_RESERVE);
  if (count === 1) return [(top + bottom) / 2];
  return Array.from({ length: count }, (_, i) => top + (bottom - top) * i / (count - 1));
}

/**
 * Bipartite incidence layout: vertices left, hyperedges right, one straight
 * link per displayed incidence. Coordinates are canvas CSS pixels.
 */
export function bipartiteLayout({ vertices = [], hyperedges = [], width = 800, height = 520, order = "source" } = {}) {
  const orderedVertices = orderDisplayedVertices(vertices, hyperedges, order);
  const orderedHyperedges = orderDisplayedHyperedges(hyperedges, order);
  const columnInset = Math.min(130, Math.max(56, width * 0.22));
  const vertexX = columnInset;
  const hyperedgeX = Math.max(vertexX + 40, width - columnInset);
  const vertexYs = spreadY(orderedVertices.length, height);
  const hyperedgeYs = spreadY(orderedHyperedges.length, height);
  const vertexNodes = orderedVertices.map((entry, index) => ({
    ...entry, index, x: vertexX, y: vertexYs[index],
  }));
  const hyperedgeNodes = orderedHyperedges.map((entry, index) => ({
    ...entry, index, x: hyperedgeX, y: hyperedgeYs[index],
  }));
  const vertexById = new Map(vertexNodes.map(node => [String(node.id), node]));
  const links = [];
  for (const hyperedgeNode of hyperedgeNodes) {
    for (const vertex of new Set((hyperedgeNode.hyperedge.vertices ?? []).map(String))) {
      const vertexNode = vertexById.get(vertex);
      if (!vertexNode) continue;
      links.push({
        vertexId: vertexNode.id, hyperedgeId: hyperedgeNode.id,
        x1: vertexNode.x, y1: vertexNode.y, x2: hyperedgeNode.x, y2: hyperedgeNode.y,
      });
    }
  }
  return {
    vertexNodes, hyperedgeNodes, links, width, height, order,
    vertexLabelStep: labelStepFor(vertexNodes.length, height - BIPARTITE_TOP_RESERVE - BIPARTITE_BOTTOM_RESERVE),
    hyperedgeLabelStep: labelStepFor(hyperedgeNodes.length, height - BIPARTITE_TOP_RESERVE - BIPARTITE_BOTTOM_RESERVE),
  };
}

/** Drawn bipartite vertex radius: base (8 or size-by-degree) + emphasis. */
export function bipartiteVertexDrawRadius(baseRadius = 8, emphasized = false) {
  return baseRadius + (emphasized ? 3 : 0);
}

/** Drawn bipartite hyperedge square half-side. */
export function bipartiteHyperedgeHalfSide(emphasized = false) {
  return emphasized ? 10 : 8;
}

export const BIPARTITE_HYPEREDGE_CORNER_RADIUS = 3;

/** Stroke widths used when drawing bipartite nodes (world units). */
export function bipartiteStrokeWidth(kind, emphasized = false) {
  if (kind === "vertex") return emphasized ? 2 : 1.25;
  return emphasized ? 2.5 : 1.25;
}

/**
 * Exact outer boundary of the drawn bipartite hyperedge shape (V2-R02).
 * Canvas strokes are centred on the path, so the visible shape is the
 * rounded square of half-side `bipartiteHyperedgeHalfSide` expanded by
 * half the stroke width in EVERY direction — including the corner arc,
 * whose radius therefore grows by the same half-stroke. Expanding the
 * half-side while keeping the corner radius at 3 (the pre-residual bug)
 * makes the hit region squarer than the drawn shape near corners and
 * accepts points outside the visible stroke. Hit tolerance is exactly
 * this outer boundary: no additional slack is added (canvas
 * antialiasing may paint a faint fringe of at most ~0.5 device px beyond
 * it, which is not treated as part of the shape).
 */
export function bipartiteHyperedgeHitGeometry(emphasized = false) {
  const strokeWidth = bipartiteStrokeWidth("hyperedge", emphasized);
  return {
    half: bipartiteHyperedgeHalfSide(emphasized) + strokeWidth / 2,
    cornerRadius: BIPARTITE_HYPEREDGE_CORNER_RADIUS + strokeWidth / 2,
    strokeWidth,
  };
}

/** Exact outer radius of the drawn bipartite vertex circle incl. stroke. */
export function bipartiteVertexHitRadius(baseRadius = 8, emphasized = false) {
  return bipartiteVertexDrawRadius(baseRadius, emphasized)
    + bipartiteStrokeWidth("vertex", emphasized) / 2;
}

function pointInRoundedSquare(x, y, cx, cy, half, corner) {
  const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
  if (dx > half || dy > half) return false;
  const inner = half - corner;
  if (dx <= inner || dy <= inner) return true;
  return Math.hypot(dx - inner, dy - inner) <= corner;
}

/**
 * Render-equivalent bipartite hit test. A point hits a node iff it lies
 * inside the shape actually drawn for that node (circle incl.
 * size-by-degree base radius and emphasis growth; rounded square incl.
 * emphasis growth), expanded by half the drawn stroke width. The same
 * radius/half-side functions drive drawing in Viz.jsx, so hit and render
 * geometry cannot drift. Coordinates are world/layout units; callers
 * convert screen points through the pan/zoom transform first (see
 * hitBipartiteNodeScreen), which makes the test zoom-consistent by
 * construction. Nearest centre wins among overlapping shapes.
 * Options: radiusForVertex(node, emphasized), emphasizedVertexIds /
 * emphasizedHyperedgeIds (Sets of canonical IDs, or predicates).
 * Legacy { threshold } callers get the old nearest-centre behaviour.
 */
export function hitBipartiteNode(layout, x, y, options = {}) {
  if (!layout) return null;
  const { threshold = null, radiusForVertex = null,
    emphasizedVertexIds = null, emphasizedHyperedgeIds = null } = options;
  const isEmphasized = (set, id) => typeof set === "function"
    ? Boolean(set(id)) : Boolean(set?.has?.(String(id)));
  let best = null;
  const consider = (kind, node, inside) => {
    if (!inside) return;
    const distance = Math.hypot(node.x - x, node.y - y);
    if (!best || distance < best.distance) best = { kind, id: node.id, node, distance };
  };
  for (const node of layout.vertexNodes) {
    const emphasized = isEmphasized(emphasizedVertexIds, node.id);
    const base = radiusForVertex ? radiusForVertex(node, emphasized) : 8;
    const radius = bipartiteVertexHitRadius(base, emphasized);
    consider("vertex", node, threshold != null
      ? Math.hypot(node.x - x, node.y - y) <= threshold
      : Math.hypot(node.x - x, node.y - y) <= radius);
  }
  for (const node of layout.hyperedgeNodes) {
    const emphasized = isEmphasized(emphasizedHyperedgeIds, node.id);
    const { half, cornerRadius } = bipartiteHyperedgeHitGeometry(emphasized);
    consider("hyperedge", node, threshold != null
      ? Math.hypot(node.x - x, node.y - y) <= threshold
      : pointInRoundedSquare(x, y, node.x, node.y, half, cornerRadius));
  }
  return best;
}

/** Screen-space bipartite hit test through a {x, y, s} pan/zoom transform. */
export function hitBipartiteNodeScreen(layout, screenX, screenY, transform = { x: 0, y: 0, s: 1 }, options = {}) {
  const scale = Math.max(transform?.s ?? 1, 0.0001);
  return hitBipartiteNode(layout,
    (screenX - (transform?.x ?? 0)) / scale,
    (screenY - (transform?.y ?? 0)) / scale, options);
}

/**
 * Incidence matrix layout. Rows are vertices and columns hyperedges, unless
 * there are more displayed hyperedges than vertices, in which case the
 * matrix is transposed (rows hyperedges, columns vertices). This is a fixed
 * deterministic count rule; it does NOT maximise cell size (the canvas is
 * wider than tall, so a dimension-aware rule could differ) and no such claim
 * is made. `transposed` records which orientation applies, and every cell
 * carries both
 * vertexId and hyperedgeId so axis semantics are never ambiguous.
 * Cells are square, centred in the area right/below the axis-label margins.
 */
export function matrixLayout({ vertices = [], hyperedges = [], width = 800, height = 520, order = "source" } = {}) {
  const orderedVertices = orderDisplayedVertices(vertices, hyperedges, order);
  const orderedHyperedges = orderDisplayedHyperedges(hyperedges, order);
  const transposed = orderedHyperedges.length > orderedVertices.length;
  const rows = (transposed ? orderedHyperedges : orderedVertices)
    .map(entry => ({ ...entry, kind: transposed ? "hyperedge" : "vertex" }));
  const cols = (transposed ? orderedVertices : orderedHyperedges)
    .map(entry => ({ ...entry, kind: transposed ? "vertex" : "hyperedge" }));
  const marginLeft = 92, marginTop = 54, marginRight = 16, marginBottom = 34; // bottom reserve: HTML caption overlay
  const areaWidth = Math.max(1, width - marginLeft - marginRight);
  const areaHeight = Math.max(1, height - marginTop - marginBottom);
  const cellSize = rows.length && cols.length
    ? Math.min(areaWidth / cols.length, areaHeight / rows.length) : 0;
  const originX = marginLeft + (areaWidth - cellSize * cols.length) / 2;
  const originY = marginTop + (areaHeight - cellSize * rows.length) / 2;
  const rowIndex = new Map(rows.map((entry, i) => [String(entry.id), i]));
  const colIndex = new Map(cols.map((entry, i) => [String(entry.id), i]));
  const memberKeys = new Set();
  const occupiedCells = new Set();
  const cells = [];
  for (const hyperedge of hyperedges ?? []) {
    for (const vertex of new Set((hyperedge.vertices ?? []).map(String))) {
      const row = transposed ? rowIndex.get(String(hyperedge.id)) : rowIndex.get(vertex);
      const col = transposed ? colIndex.get(vertex) : colIndex.get(String(hyperedge.id));
      if (row == null || col == null) continue;
      memberKeys.add(JSON.stringify([vertex, String(hyperedge.id)]));
      // One cell per (row, col): duplicate hyperedge IDs or repeated
      // memberships must never double-draw a cell or inflate density.
      const cellKey = `${row}:${col}`;
      if (occupiedCells.has(cellKey)) continue;
      occupiedCells.add(cellKey);
      cells.push({
        vertexId: vertex, hyperedgeId: hyperedge.id, row, col,
        x: originX + col * cellSize, y: originY + row * cellSize,
        width: cellSize, height: cellSize,
      });
    }
  }
  const renderMode = matrixRenderMode(cellSize);
  return {
    rows, cols, cells, memberKeys, transposed, cellSize,
    originX, originY, width, height, order,
    renderMode,
    densityMode: renderMode === "density",
    // Axis labels are suppressed outright in density mode and whenever
    // cells are too small for a label row to align with its cells.
    axisLabelsVisible: renderMode === "exact" && cellSize >= MATRIX_LABEL_MIN_CELL_PX,
    rowLabelStep: labelStepFor(rows.length, cellSize * rows.length),
    colLabelStep: labelStepFor(cols.length, cellSize * cols.length),
  };
}

/** Matrix cell under a point, with membership, or null outside the grid. */
/**
 * Matrix cell-coordinate lookup: O(1) arithmetic (row/column from the
 * pointer position) plus O(1) average member-set lookup. This is NOT
 * the full hover operation: exact-mode hover additionally resolves the
 * hyperedge record and partial-display metadata (linear scan over the
 * bounded displayed hyperedges, <= 200), and density-mode hover scans
 * the memoized density-block array (O(B), B = occupied blocks) to find
 * the hovered block before reporting its aggregate. See
 * docs/CANDY_VIZ_MODULE_ARCHITECTURE.md "Complexity" (M1-R05 G.3).
 */
export function hitMatrixCell(layout, x, y) {
  if (!layout || !(layout.cellSize > 0)) return null;
  const col = Math.floor((x - layout.originX) / layout.cellSize);
  const row = Math.floor((y - layout.originY) / layout.cellSize);
  if (row < 0 || col < 0 || row >= layout.rows.length || col >= layout.cols.length) return null;
  const rowEntry = layout.rows[row], colEntry = layout.cols[col];
  const vertexId = layout.transposed ? colEntry.id : rowEntry.id;
  const hyperedgeId = layout.transposed ? rowEntry.id : colEntry.id;
  return {
    row, col, rowId: rowEntry.id, colId: colEntry.id, vertexId, hyperedgeId,
    member: layout.memberKeys.has(JSON.stringify([String(vertexId), String(hyperedgeId)])),
    x: layout.originX + col * layout.cellSize,
    y: layout.originY + row * layout.cellSize,
    width: layout.cellSize, height: layout.cellSize,
  };
}

/**
 * Below this EFFECTIVE on-screen cell size (CSS px) individual membership
 * is not visually resolvable: a filled rect would be subpixel and
 * antialiasing/min-size inflation can paint over an adjacent nonmember
 * cell centre, falsely implying membership. Such matrices render as
 * aggregated density blocks instead, captioned as unresolved.
 * (V2-R01: the threshold applies to cellSize * zoom, never to the
 * layout cell size alone — zooming in can restore exact mode and
 * zooming out must demote exact mode to density.)
 */
export const MATRIX_EXACT_MIN_CELL_PX = 2;
/** Axis labels need at least this layout cell size to align with cells. */
export const MATRIX_LABEL_MIN_CELL_PX = 3;

/**
 * Effective on-screen cell size in CSS pixels under the pan/zoom
 * transform scale `zoom`. Pan does not change cell size. Device pixel
 * ratio does not enter the threshold: the 2px rule is a CSS-pixel
 * resolvability rule (what the user can distinguish and point at), and
 * a higher DPR only rasterises the same CSS geometry more sharply — it
 * does not make a sub-2-CSS-px cell individually identifiable, so
 * counting DPR toward exactness would overclaim. DPR is accounted
 * where it is relevant: canvas backing-store sizing in Viz.jsx
 * (computeCanvasBackingSize), so drawn geometry is not upscaled.
 */
export function effectiveMatrixCellPx(cellSize, zoom = 1) {
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  return (Number.isFinite(cellSize) ? cellSize : 0) * scale;
}

/** Effective cell size in device pixels (informational; see above). */
export function effectiveMatrixCellDevicePx(cellSize, zoom = 1, devicePixelRatio = 1) {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return effectiveMatrixCellPx(cellSize, zoom) * dpr;
}

export function matrixRenderMode(cellSize, zoom = 1) {
  return effectiveMatrixCellPx(cellSize, zoom) >= MATRIX_EXACT_MIN_CELL_PX ? "exact" : "density";
}

/**
 * Axis labels are shown only in effective exact mode and only when the
 * layout cell is large enough for a label row to align with its cells.
 * Zooming a density matrix into exact mode does not by itself enable
 * labels (font and spacing scale together); hover identifies cells.
 */
export function matrixAxisLabelsVisible(layout, zoom = 1) {
  if (!layout) return false;
  return matrixRenderMode(layout.cellSize, zoom) === "exact"
    && layout.cellSize >= MATRIX_LABEL_MIN_CELL_PX;
}

/**
 * Exact-mode filled rect for one member cell. The rect is always contained
 * within the cell bounds and is NEVER inflated to a minimum pixel size, so
 * it cannot cover any part of an adjacent (possibly nonmember) cell.
 */
export function matrixCellRect(cell) {
  const inset = cell.width >= 6 ? 1 : 0;
  return {
    x: cell.x + inset, y: cell.y + inset,
    width: Math.max(0, cell.width - inset * 2),
    height: Math.max(0, cell.height - inset * 2),
  };
}

/**
 * Neutral density palette (V2-R03): a single slate-grey hue whose alpha
 * encodes ONLY the occupied proportion of a block. It deliberately does
 * not reuse hyperedge identity colors or update-state colors, so a
 * density block can never be read as a particular hyperedge or as an
 * added/removed/unchanged state.
 */
export const MATRIX_DENSITY_RGB = "71,85,105";
export function matrixDensityFill(density) {
  const proportion = Math.min(1, Math.max(0, Number.isFinite(density) ? density : 0));
  return `rgba(${MATRIX_DENSITY_RGB},${(0.15 + 0.85 * proportion).toFixed(3)})`;
}

/** Cells per density-block side for ~blockPx effective screen pixels. */
export function matrixDensityPerBlock(cellSize, blockPx = 4, zoom = 1) {
  const effective = effectiveMatrixCellPx(cellSize, zoom);
  if (!(effective > 0)) return 1;
  return Math.max(1, Math.ceil(blockPx / effective));
}

/**
 * Density-mode aggregation (V2-R01/R03): unique occupied cells grouped
 * into blocks of roughly blockPx EFFECTIVE screen pixels (zoom-aware,
 * so blocks stay bounded aggregates at any zoom). Each block reports
 * `count` = unique occupied cells, `capacity` = actual cells in the
 * block (partial edge blocks use their true smaller capacity), and
 * `density` = count / capacity — a proportion, never an absolute count
 * encoding. Duplicate cells/memberships cannot inflate count. Blocks
 * are contained in the grid area and make no per-cell membership,
 * identity, or update-state claim.
 * Complexity: O(I) average (hash dedupe + grouping, I = displayed
 * incidences, bounded by the 3,000 preview budget) plus O(B log B) to
 * sort B occupied blocks (B <= I) into row-major order.
 */
export function matrixDensityBlocks(layout, blockPx = 4, zoom = 1) {
  if (!layout || !(layout.cellSize > 0)) return [];
  const perBlock = matrixDensityPerBlock(layout.cellSize, blockPx, zoom);
  const byKey = new Map();
  const seenCells = new Set();
  for (const cell of layout.cells) {
    const cellKey = `${cell.row}:${cell.col}`;
    if (seenCells.has(cellKey)) continue;
    seenCells.add(cellKey);
    const blockRow = Math.floor(cell.row / perBlock);
    const blockCol = Math.floor(cell.col / perBlock);
    const key = `${blockRow}:${blockCol}`;
    let block = byKey.get(key);
    if (!block) {
      const rowsInBlock = Math.min(perBlock, layout.rows.length - blockRow * perBlock);
      const colsInBlock = Math.min(perBlock, layout.cols.length - blockCol * perBlock);
      block = {
        blockRow, blockCol, count: 0, perBlock,
        capacity: Math.max(1, rowsInBlock * colsInBlock),
        x: layout.originX + blockCol * perBlock * layout.cellSize,
        y: layout.originY + blockRow * perBlock * layout.cellSize,
        width: colsInBlock * layout.cellSize,
        height: rowsInBlock * layout.cellSize,
      };
      byKey.set(key, block);
    }
    block.count += 1;
  }
  return [...byKey.values()]
    .map(block => ({ ...block, occupied: block.count, density: block.count / block.capacity }))
    .sort((a, b) => a.blockRow - b.blockRow || a.blockCol - b.blockCol);
}

// ---------------------------------------------------------------------------
// Viz M1 shared representation utilities. previewGeometry.js is the narrow
// shared-utility surface representation modules may import (plus theme and
// graph-identifier helpers); modules never import each other. Everything
// here is pure and input-non-mutating.
// ---------------------------------------------------------------------------

/** Darken a #RRGGBB colour toward black (readable label text on white). */
export function shadeHexColor(hex, amount) {
  const match = /^#([0-9a-fA-F]{6})$/.exec(String(hex));
  if (!match) return hex;
  const value = parseInt(match[1], 16);
  const channel = shift => Math.round(((value >> shift) & 255) * (1 - amount))
    .toString(16).padStart(2, "0");
  return "#" + channel(16) + channel(8) + channel(0);
}

/**
 * Vertex fill under the active color encoding. Algorithm-result and
 * degree colors win over the default; `dim` only affects the default.
 * Callers apply their own highlight/drag overrides on top.
 */
export function resolveVertexFill({
  colorMode = "identity",
  componentColors = null,
  degreeMap = null,
  minDegree = 0,
  maxDegree = 0,
  vertexId,
  dim = false,
} = {}) {
  const key = String(vertexId);
  const componentColor = colorMode === "component" && componentColors?.get
    ? componentColors.get(key) : undefined;
  const degreeFill = colorMode === "degree"
    ? degreeColor(degreeMap?.get(key) ?? 0, minDegree, maxDegree) : undefined;
  return componentColor ?? degreeFill ?? (dim ? "#D4D7DC" : "#3E6489");
}

/**
 * Hover/selection info for one vertex over the DISPLAYED hyperedges.
 * Degree is complete-graph and only claimed when degree encodings are
 * available (never during update preview). Labels are caller-supplied so
 * each representation keeps its exact wording.
 */
export function buildVertexHoverInfo({
  vertexId,
  hyperedges = [],
  degreeMap = null,
  degreeEncodingsAvailable = true,
  membershipLabel = "in (displayed): ",
  updateMembershipLabel = "in (displayed update preview): ",
} = {}) {
  const containing = hyperedges.filter(
    hyperedge => (hyperedge.vertices ?? []).map(String).includes(String(vertexId)),
  );
  const degreeLines = degreeEncodingsAvailable
    ? ["degree (complete graph): " + (degreeMap?.get(String(vertexId)) ?? 0)] : [];
  return {
    title: String(vertexId),
    lines: [...degreeLines,
      (degreeEncodingsAvailable ? membershipLabel : updateMembershipLabel)
        + (containing.map(hyperedge => hyperedge.id).join(", ") || "none")],
  };
}

/**
 * Hover/selection info for one hyperedge from precomputed metadata
 * entries plus honest partial-display reporting.
 */
export function buildHyperedgeHoverInfo({ hyperedge, metadataEntries = [], partial = null } = {}) {
  const lines = metadataEntries.map(([key, value]) => `${key}: ${value}`);
  if (partial?.partial) {
    lines.push(`partially displayed: ${partial.displayed} of ${partial.total} members`);
  }
  return { title: hyperedge?.id, lines };
}
