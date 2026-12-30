import assert from "node:assert/strict";
import {
  assignIdentityColors,
  buildIdentityLegend,
  computeHyperedgeBounds,
  computeHyperedgeTube,
  computeVertexDegrees,
  degreeColor,
  degreeEndpoints,
  distanceToTube,
  hitHyperedgeTube,
  hitNode,
  logDegreeT,
  partialDisplayInfo,
  refreshTubePositions,
  shouldShowVertexLabel,
  tubeCacheKey,
  TUBE_RADIUS,
  UNCOLORED_HYPEREDGE,
  vertexLabelZoomThreshold,
  vertexRadiusForDegree,
} from "../src/visualization/previewGeometry.js";
import { PALETTE } from "../src/theme.js";

const node = (id, x, y) => ({ id, x, y });
const record = (id, vertices) => ({ id, vertices, time: null, weight: 1, attributes: {} });

// --- Tube geometry: degenerate sizes -------------------------------------
assert.equal(computeHyperedgeTube([]), null);
assert.equal(computeHyperedgeTube(null), null);

const single = computeHyperedgeTube([node("a", 10, 20)]);
assert.deepEqual(single.memberIds, ["a"]);
assert.deepEqual(single.segments, []);
assert.equal(distanceToTube(10, 20, single), 0);
assert.equal(distanceToTube(13, 24, single), 5);

const pair = computeHyperedgeTube([node("b", 100, 0), node("a", 0, 0)]);
assert.deepEqual(pair.memberIds, ["a", "b"], "members sorted by canonical ID");
assert.equal(pair.segments.length, 1);
assert.equal(pair.segments[0].fromId, "a", "Prim starts at smallest canonical ID");

// --- MST correctness + determinism + tie-break ----------------------------
const square = [node("d", 100, 100), node("b", 100, 0), node("a", 0, 0), node("c", 0, 100)];
const tube1 = computeHyperedgeTube(square);
const tube2 = computeHyperedgeTube([...square].reverse());
assert.deepEqual(tube1.segments, tube2.segments, "input order must not change the tube");
assert.equal(tube1.segments.length, 3, "spanning tree over 4 members has 3 segments");
const totalLength = tube1.segments.reduce(
  (sum, s) => sum + Math.hypot(s.ax - s.bx, s.ay - s.by), 0);
assert.equal(totalLength, 300, "MST of a 100x100 square has total length 300");
// All four sides tie at 100; tie-break (distance, fromId, toId) is exact.
assert.deepEqual(
  tube1.segments.map(s => `${s.fromId}-${s.toId}`),
  ["a-b", "a-c", "b-d"],
);

// Duplicate and coincident members collapse deterministically.
const coincident = computeHyperedgeTube([node("a", 0, 0), node("a", 5, 5), node("b", 0, 0), node("c", 30, 0)]);
assert.deepEqual(coincident.memberIds, ["a", "b", "c"]);
assert.equal(coincident.segments.length, 2);
assert.equal(distanceToTube(0, 0, coincident), 0);

// Large hyperedge: spanning tree segment count and determinism.
const large = Array.from({ length: 60 }, (_, i) =>
  node(`v${String(i).padStart(2, "0")}`, (i * 37) % 400, (i * 91) % 300));
const largeTube = computeHyperedgeTube(large);
assert.equal(largeTube.segments.length, 59);
assert.deepEqual(computeHyperedgeTube([...large].reverse()).segments, largeTube.segments);

// --- False-membership regression ------------------------------------------
// Non-member f sits at the centroid: inside the old bounding ellipse, but
// farther than the tube radius from every MST segment.
const members = [node("a", 0, 0), node("b", 200, 0), node("c", 200, 200), node("d", 0, 200)];
const bounds = computeHyperedgeBounds(members);
const f = node("f", bounds.cx, bounds.cy);
const normalized = Math.hypot((f.x - bounds.cx) / bounds.rx, (f.y - bounds.cy) / bounds.ry);
assert.ok(normalized < 1, "fixture: f is inside the old ellipse");
const tube = computeHyperedgeTube(members);
assert.ok(distanceToTube(f.x, f.y, tube) > TUBE_RADIUS,
  "tube glyph must exclude the non-member the ellipse implied");
assert.deepEqual(tube.memberIds, ["a", "b", "c", "d"], "member-ring set is displayed membership");

// --- Hit testing ------------------------------------------------------------
const nodes = new Map([...members, f].map(n => [n.id, n]));
const graph = [record("E1", ["a", "b", "c", "d"]), record("E2", ["f"])];
assert.equal(hitHyperedgeTube(graph, nodes, 100, 0)?.hyperedge.id, "E1",
  "point on the tube centreline hits");
assert.equal(hitHyperedgeTube(graph, nodes, f.x, f.y)?.hyperedge.id, "E2",
  "centroid hits only the singleton tube there, not E1");
assert.equal(hitHyperedgeTube(graph, nodes, 100, 60), null,
  "point beyond tube radius + tolerance misses");
// Tolerance is zoom-scaled: 15 world units off-centreline hits at zoom 1
// (radius 11 + 8) but misses at zoom 4 (radius 11 + 2).
assert.equal(hitHyperedgeTube(graph, nodes, 100, 15, { zoom: 1 })?.hyperedge.id, "E1");
assert.equal(hitHyperedgeTube(graph, nodes, 100, 15, { zoom: 4 }), null);

// --- Degree from the complete graph, not the bounded preview ---------------
const complete = [
  record("h1", ["a", "b"]),
  record("h2", ["a", "c"]),
  record("h3", ["a", "a", "d"]), // duplicate listing counts once
  record("h4", ["b", "c"]),
];
const preview = complete.slice(0, 1);
assert.equal(computeVertexDegrees(preview).get("a"), 1);
assert.equal(computeVertexDegrees(complete).get("a"), 3,
  "degree helper over the full graph must not understate preview degree");
assert.equal(computeVertexDegrees(complete).get("b"), 2);
assert.equal(computeVertexDegrees([]).size, 0);

// --- Identity colors: no cycling, legend matches ---------------------------
const colors = assignIdentityColors(20, PALETTE);
assert.equal(colors.length, 20);
assert.deepEqual(colors.slice(0, PALETTE.length), PALETTE);
assert.ok(colors.slice(PALETTE.length).every(c => c === UNCOLORED_HYPEREDGE),
  "hyperedges beyond the palette are neutral, never cycled");
assert.notEqual(colors[PALETTE.length], PALETTE[0]);

const many = Array.from({ length: 18 }, (_, i) => record(`h${i}`, ["a"]));
const legend = buildIdentityLegend(many, PALETTE);
assert.equal(legend.entries.length, PALETTE.length);
assert.equal(legend.additionalCount, 3);
assert.deepEqual(legend.entries.map(e => e.color), colors.slice(0, PALETTE.length),
  "legend colors match drawn identity colors exactly");
assert.equal(buildIdentityLegend(many.slice(0, 3), PALETTE).additionalCount, 0);

// --- Log degree scale + size ------------------------------------------------
assert.equal(logDegreeT(1, 1, 100), 0);
assert.equal(logDegreeT(100, 1, 100), 1);
assert.ok(logDegreeT(13, 1, 100) > 0.45 && logDegreeT(13, 1, 100) < 0.55,
  "log scale: degree 13 sits near the middle of 1..100");
assert.equal(logDegreeT(5, 5, 5), 0.5, "degenerate range is mid-scale");
assert.match(degreeColor(1, 1, 100), /^#[0-9a-f]{6}$/);
assert.notEqual(degreeColor(1, 1, 100), degreeColor(100, 1, 100));

assert.equal(vertexRadiusForDegree(1), 8);
assert.equal(vertexRadiusForDegree(0), 6, "clamped below");
assert.equal(vertexRadiusForDegree(10_000), 18, "clamped above");
assert.ok(vertexRadiusForDegree(4) > vertexRadiusForDegree(1));

// --- Label declutter ----------------------------------------------------------
assert.equal(vertexLabelZoomThreshold(10), 0);
assert.equal(vertexLabelZoomThreshold(100), 1);
assert.equal(vertexLabelZoomThreshold(1000), 1.5);
assert.equal(shouldShowVertexLabel({ zoom: 1, vertexCount: 1000 }), false);
assert.equal(shouldShowVertexLabel({ zoom: 1, vertexCount: 1000, emphasized: true }), true,
  "selected/hovered/searched labels always show");
assert.equal(shouldShowVertexLabel({ zoom: 2, vertexCount: 1000 }), true);
assert.equal(shouldShowVertexLabel({ zoom: 0.5, vertexCount: 10 }), true);

// --- Label anchor lies on the tube, not at the centroid ---------------------
{
  // Spread triangle: centroid (100, 33) is far from every segment; the anchor
  // must sit within label offset of an MST segment.
  const tube = computeHyperedgeTube([node("a", 0, 0), node("b", 100, 100), node("c", 200, 0)]);
  const d = distanceToTube(tube.anchor.x, tube.anchor.y, tube);
  assert.ok(d <= TUBE_RADIUS + 6 + 1e-9, `anchor within label offset of tube, got ${d}`);
  assert.ok(Math.abs(tube.anchor.x - 50) < 20, "anchor near first longest MST segment, not centroid x=100");
  const single = computeHyperedgeTube([node("x", 10, 20)]);
  assert.deepEqual(single.anchor, { x: 10, y: 20 - TUBE_RADIUS - 6 });
}

// --- Dense Prim equivalence vs brute-force reference ------------------------
// Reference: the original O(k^3) rescan semantics — start smallest canonical
// ID, each step global minimum by (distance, fromId, toId).
function bruteForceSegments(memberNodes) {
  const byId = new Map();
  for (const n of memberNodes) if (!byId.has(String(n.id))) byId.set(String(n.id), { id: String(n.id), x: n.x, y: n.y });
  const members = [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (members.length < 2) return [];
  const inTree = new Set([members[0].id]);
  const segments = [];
  while (inTree.size < members.length) {
    let best = null;
    for (const from of members) {
      if (!inTree.has(from.id)) continue;
      for (const to of members) {
        if (inTree.has(to.id)) continue;
        const distance = Math.hypot(from.x - to.x, from.y - to.y);
        if (!best || distance < best.distance
          || (distance === best.distance && (from.id < best.fromId
            || (from.id === best.fromId && to.id < best.toId)))) {
          best = { fromId: from.id, toId: to.id, ax: from.x, ay: from.y, bx: to.x, by: to.y, distance };
        }
      }
    }
    segments.push({ fromId: best.fromId, toId: best.toId, ax: best.ax, ay: best.ay, bx: best.bx, by: best.by });
    inTree.add(best.toId);
  }
  return segments;
}
// Seeded PRNG (mulberry32) — deterministic fixtures, no Math.random.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
for (let trial = 0; trial < 60; trial += 1) {
  const rand = seededRandom(1000 + trial);
  const k = 2 + Math.floor(rand() * 14);
  // Small integer grid forces frequent exact distance ties.
  const pts = Array.from({ length: k }, (_, i) =>
    node(`v${String(i).padStart(2, "0")}`, Math.floor(rand() * 6) * 10, Math.floor(rand() * 6) * 10));
  assert.deepEqual(computeHyperedgeTube(pts).segments, bruteForceSegments(pts),
    `dense Prim must match brute-force semantics (trial ${trial}, k=${k})`);
  assert.deepEqual(computeHyperedgeTube([...pts].reverse()).segments, bruteForceSegments(pts),
    `input order must not matter (trial ${trial})`);
}

// --- Tube cache key: structured, adversarial IDs ----------------------------
{
  const sep = "\u0001";
  const setA = [node(`a${sep}b`, 0, 0), node("c", 40, 0)];
  const setB = [node("a", 0, 0), node(`b${sep}c`, 40, 0)];
  assert.notEqual(tubeCacheKey(setA), tubeCacheKey(setB),
    "separator-bearing IDs must not collide across different member sets");
  const tricky1 = [node("a|b;c,d", 0, 0), node("e", 40, 40)];
  const tricky2 = [node("a", 0, 0), node("b;c,d|e", 40, 40)];
  assert.notEqual(tubeCacheKey(tricky1), tubeCacheKey(tricky2));
  assert.equal(tubeCacheKey(setA), tubeCacheKey([...setA].reverse()),
    "same member set, different input order => same key");
  // Coordinate-ID association matters: swapping positions changes the key.
  const swapped = [node(`a${sep}b`, 40, 0), node("c", 0, 0)];
  assert.notEqual(tubeCacheKey(setA), tubeCacheKey(swapped),
    "positions are associated with their vertex IDs");
  // Sub-grid motion keeps the key (topology hysteresis); grid crossing changes it.
  assert.equal(tubeCacheKey([node("a", 0, 0)]), tubeCacheKey([node("a", 1, 1)]));
  assert.notEqual(tubeCacheKey([node("a", 1, 1)]), tubeCacheKey([node("a", 9, 1)]));
  // Duplicate IDs keep first occurrence, matching computeHyperedgeTube.
  assert.equal(tubeCacheKey([node("a", 0, 0), node("a", 400, 400)]), tubeCacheKey([node("a", 0, 0)]));
}

// --- Shared hit geometry: callbacks + refreshed positions -------------------
{
  const pts = [node("a", 0, 0), node("b", 200, 0)];
  const cached = computeHyperedgeTube(pts);
  const moved = [node("a", 0, 50), node("b", 200, 50)];
  const refreshed = refreshTubePositions(cached, moved);
  assert.deepEqual(refreshed.segments.map(s2 => `${s2.fromId}-${s2.toId}`), ["a-b"],
    "refresh keeps topology");
  assert.equal(refreshed.segments[0].ay, 50, "refresh moves endpoints to live positions");
  assert.ok(Math.abs(refreshed.anchor.y - (50 - TUBE_RADIUS - 6)) < 1e-9,
    "anchor recomputed from live positions");
  const graph2 = [record("E1", ["a", "b"])];
  const nodeMap = new Map(moved.map(n => [n.id, n]));
  // Drawn radius for a selected tube is TUBE_RADIUS + 3: a point 16 units
  // off-centreline at zoom 4 hits only with the selected radius
  // (11 + 3 + 8/4 = 16), not the base radius (11 + 2 = 13).
  const opts = { zoom: 4, tubeForHyperedge: () => refreshed };
  assert.equal(hitHyperedgeTube(graph2, nodeMap, 100, 66, opts), null,
    "base radius misses at 16 units, zoom 4");
  assert.equal(
    hitHyperedgeTube(graph2, nodeMap, 100, 66, { ...opts, radiusForHyperedge: () => TUBE_RADIUS + 3 })?.hyperedge.id,
    "E1", "selected drawn radius hits at 16 units, zoom 4");
}

// --- hitNode zoom: drawn radius is world units ------------------------------
{
  const nodeMap = new Map([["a", node("a", 0, 0)]]);
  const big = () => 18;
  assert.equal(hitNode(nodeMap, 17, 0, { zoom: 8, radiusForNode: big })?.id, "a",
    "inside drawn radius 18 must hit even at zoom 8");
  assert.equal(hitNode(nodeMap, 25, 0, { zoom: 8, radiusForNode: big }), null,
    "outside max(drawn 18, 18/8) must miss at zoom 8");
  assert.equal(hitNode(nodeMap, 30, 0, { zoom: 0.5, radiusForNode: () => 8 })?.id, "a",
    "low-zoom screen tolerance stays generous: max(8, 36)");
  // Legacy behaviour without radiusForNode unchanged: 18/zoom.
  assert.equal(hitNode(nodeMap, 17, 0, { zoom: 8 }), null);
  assert.equal(hitNode(nodeMap, 17, 0, { zoom: 1 })?.id, "a");
}

// --- Partial display + degree endpoints -------------------------------------
{
  const fullMembers = Array.from({ length: 1200 }, (_, i) => `v${i}`);
  const displayedMembers = fullMembers.slice(0, 1000);
  assert.deepEqual(partialDisplayInfo(displayedMembers, fullMembers),
    { displayed: 1000, total: 1200, partial: true },
    "1200-member hyperedge truncated to 1000 displayed is partial");
  assert.deepEqual(partialDisplayInfo(["a", "b", "b"], ["a", "b"]),
    { displayed: 2, total: 2, partial: false }, "duplicates count once");
  assert.deepEqual(partialDisplayInfo([], []), { displayed: 0, total: 0, partial: false });

  // Endpoints over the complete graph, including non-displayed vertices.
  const degrees = computeVertexDegrees([
    record("h1", ["a", "b"]), record("h2", ["a", "c"]),
    record("h3", ["a", "d"]), record("h4", ["a", "e"]),
  ]);
  assert.deepEqual(degreeEndpoints(degrees), { min: 1, max: 4 });
  assert.deepEqual(degreeEndpoints(new Map()), { min: 0, max: 0 });
}

// --- Identity legend reflects update-semantics override ---------------------
{
  const edges = [record("h0", ["a"]), record("h1", ["b"])];
  const semantics = new Map([["h1", "deleted"]]);
  const withSemantics = buildIdentityLegend(edges, PALETTE, undefined, semantics, { deleted: "#be123c" });
  assert.equal(withSemantics.entries[0].color, PALETTE[0]);
  assert.equal(withSemantics.entries[0].semantic, null);
  assert.equal(withSemantics.entries[1].color, "#be123c",
    "legend swatch is the drawn semantic override color");
  assert.equal(withSemantics.entries[1].semantic, "deleted");
}

console.log("CANDY Viz V1 tube glyph + encodings passed.");
