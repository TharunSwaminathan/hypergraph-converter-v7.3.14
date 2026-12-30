// Tubes representation (Viz V1 glyph, M1 module): each displayed hyperedge
// is a translucent tube over the deterministic MST of its displayed member
// positions. Also renders the legacy Line Graph projection (host viewMode
// "linegraph": visual edges + vertex dots, no tubes) so the pre-M1
// behaviour is preserved exactly; Line Graph is a host view, not a
// separate representation module.
//
// The instance owns the tube-geometry cache (shared by draw and hit-test
// so both see identical geometry). Node positions, pan/zoom, selection,
// and the render schedule stay host-owned; the force-simulation step is
// requested here because it is this representation's layout, operating on
// the host-owned spatial state passed in the frame.

import {
  buildHyperedgeHoverInfo,
  buildVertexHoverInfo,
  computeHyperedgeTube,
  hitHyperedgeTube,
  hitNode,
  degreeColor,
  refreshTubePositions,
  shadeHexColor,
  shouldShowVertexLabel,
  tubeCacheKey,
  TUBE_RADIUS,
} from "../previewGeometry.js";
import { FORCE_CONSTANTS, stepHypergraphForce } from "../hypergraphLayout.js";
import { getGraphIdentifierValue, graphIdentifiersEqual } from "../../utils/graphIdentifiers.js";
import { hyperedgeMetadata } from "../previewRuntime.js";

function createTubesInstance() {
  let tubeCache = new Map();
  let disposed = false;

  function assertAlive() {
    if (disposed) throw new Error("tubes representation instance is disposed");
  }

  // Shared tube resolution for rendering AND hit-testing: same cache, same
  // structured key, same topology; coordinates/anchor refreshed to current
  // positions so both paths see identical geometry.
  function resolveTube(hyperedge, nodes) {
    const points = (hyperedge.vertices ?? [])
      .map(vertex => getGraphIdentifierValue(nodes, vertex)).filter(Boolean);
    if (!points.length) return null;
    if (tubeCache.size > 400) tubeCache.clear();
    const key = tubeCacheKey(points);
    let tube = tubeCache.get(key);
    if (!tube) { tube = computeHyperedgeTube(points); tubeCache.set(key, tube); }
    return refreshTubePositions(tube, points);
  }

  function tubeHitOptions(nodes, emphasis) {
    return {
      tubeForHyperedge: hyperedge => resolveTube(hyperedge, nodes),
      radiusForHyperedge: hyperedge => (graphIdentifiersEqual(emphasis.selectedHyperedgeId, hyperedge.id)
        || graphIdentifiersEqual(emphasis.hoverHyperedgeId, hyperedge.id))
        ? TUBE_RADIUS + 3 : TUBE_RADIUS,
    };
  }

  return {
    prepare() {
      assertAlive();
      return { flags: {} };
    },

    draw(frame) {
      assertAlive();
      const {
        ctx, width: W, height: H, input, emphasis, encodings, theme: T,
        services, simulation,
      } = frame;
      const { hyperedges: he, vertices: verts, viewMode } = input;
      const nodes = simulation.nodes;
      let forceActive = false;
      let nextAlpha = simulation.alpha;
      let forceDiagnostics = simulation.forceDiagnostics;
      if (simulation.layout === "force" && simulation.alpha > FORCE_CONSTANTS.settledAlpha) {
        const result = stepHypergraphForce({
          nodes, topology: simulation.topology, width: W, height: H,
          alpha: simulation.alpha, dragId: simulation.dragId ?? null,
        });
        // The simulation frame is read-only (M1-R03): report the next
        // alpha/diagnostics in the draw result for the host to apply.
        nextAlpha = result.alpha;
        forceDiagnostics = result;
        forceActive = result.active;
      }

      if (viewMode === "hypergraph") {
        // Tube glyph: translucent thick stroke over the deterministic MST
        // of displayed member positions. Topology is cached (structured
        // key, 4px grid) so force-layout motion does not flip the tree
        // every frame; segment endpoints/anchor follow current positions.
        he.forEach((hyperedge, index) => {
          const semantic = services.semanticFor(hyperedge);
          const color = services.hyperedgeColorFor(hyperedge, index);
          const selected = emphasis.highlightHyperedges.has(String(hyperedge.id))
            || graphIdentifiersEqual(emphasis.hoverHyperedgeId, hyperedge.id);
          const dimmed = emphasis.anySelect && !emphasis.highlightHyperedges.has(String(hyperedge.id));
          const tube = resolveTube(hyperedge, nodes);
          if (!tube) return;
          ctx.save();
          ctx.lineCap = "round"; ctx.lineJoin = "round";
          ctx.strokeStyle = color + (dimmed ? "14" : selected ? "73" : "47");
          ctx.fillStyle = color + (dimmed ? "14" : selected ? "73" : "47");
          ctx.lineWidth = (selected ? TUBE_RADIUS + 3 : TUBE_RADIUS) * 2;
          if (semantic === "deleted") ctx.setLineDash([3, 6]);
          if (tube.segments.length) {
            ctx.beginPath();
            for (const segment of tube.segments) {
              const a = getGraphIdentifierValue(nodes, segment.fromId);
              const b = getGraphIdentifierValue(nodes, segment.toId);
              if (!a || !b) continue;
              ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
            }
            ctx.stroke();
          } else {
            const only = getGraphIdentifierValue(nodes, tube.memberIds[0]);
            if (only) {
              ctx.beginPath();
              ctx.arc(only.x, only.y, selected ? TUBE_RADIUS + 3 : TUBE_RADIUS, 0, 2 * Math.PI);
              ctx.fill();
            }
          }
          ctx.setLineDash([]);
          // Displayed-membership ring for the selected/hovered hyperedge
          // (partial display is reported in selection/hover info).
          if (graphIdentifiersEqual(emphasis.selectedHyperedgeId, hyperedge.id)
            || graphIdentifiersEqual(emphasis.hoverHyperedgeId, hyperedge.id)) {
            ctx.strokeStyle = color; ctx.lineWidth = 2.5;
            for (const memberId of tube.memberIds) {
              const node = getGraphIdentifierValue(nodes, memberId);
              if (!node) continue;
              ctx.beginPath();
              ctx.arc(node.x, node.y, services.radiusForNode(node) + 5, 0, 2 * Math.PI);
              ctx.stroke();
            }
          }
          // Label declutter: first-15 colored, selected, hovered, or searched.
          if (index < services.identityPaletteSize || selected) {
            ctx.font = selected
              ? "600 12px 'Source Sans 3', system-ui, sans-serif"
              : "11px 'Source Sans 3', system-ui, sans-serif";
            ctx.fillStyle = shadeHexColor(color, 0.45) + (dimmed ? "66" : "FF");
            ctx.textAlign = "center";
            ctx.fillText(
              String(hyperedge.id) + (semantic ? ` [${semantic}]` : "")
                + (hyperedge.time != null ? " [t=" + hyperedge.time + "]" : ""),
              tube.anchor.x, tube.anchor.y,
            );
          }
          ctx.restore();
        });
      }

      // Visual relations (co-membership overlay / Line Graph projection)
      // are deliberately separate from incidence-native force topology.
      simulation.visualEdges.forEach(({ u, v }) => {
        const a = getGraphIdentifierValue(nodes, u);
        const b = getGraphIdentifierValue(nodes, v);
        if (!a || !b) return;
        const highlighted = emphasis.highlightVertices.has(String(u))
          && emphasis.highlightVertices.has(String(v));
        const dim = emphasis.anySelect && !highlighted;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = highlighted ? "rgba(200,54,26,0.85)"
          : "rgba(40,52,64," + (dim ? "0.05" : viewMode === "linegraph" ? "0.4" : "0.18") + ")";
        ctx.lineWidth = highlighted ? 2.5 : viewMode === "linegraph" ? 1.5 : 1;
        ctx.stroke();
      });

      // Algorithm traversal edges (BFS/DFS tree), drawn on top when present.
      if (simulation.algoHighlight?.edgesUsed?.length) {
        simulation.algoHighlight.edgesUsed.forEach(({ from, to }) => {
          const a = getGraphIdentifierValue(nodes, from);
          const b = getGraphIdentifierValue(nodes, to);
          if (!a || !b) return;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = T.green; ctx.lineWidth = 2.5; ctx.stroke();
        });
      }

      // Vertex dots.
      nodes.forEach(node => {
        const isDrag = simulation.dragId === node.id;
        const isHighlighted = emphasis.highlightVertices.has(String(node.id))
          || graphIdentifiersEqual(emphasis.selectedVertexId, node.id)
          || graphIdentifiersEqual(emphasis.searchHitVertexId, node.id);
        const dim = emphasis.anySelect && !isHighlighted;
        const baseRadius = services.radiusForNode(node);
        const radius = baseRadius + (isHighlighted ? 5 : isDrag ? 6 : 0);
        const vertexId = String(node.id);
        const componentColor = encodings.colorMode === "component" && encodings.componentColors?.get
          ? encodings.componentColors.get(vertexId) : undefined;
        const degreeFill = encodings.colorMode === "degree"
          ? degreeColor(encodings.degreeMap.get(vertexId) ?? 0, encodings.minDegree, encodings.maxDegree)
          : undefined;
        const isVisited = simulation.algoHighlight?.visitedVertices?.has(vertexId);
        const isFrontier = simulation.algoHighlight?.frontierVertices?.has(vertexId);
        const isCurrent = simulation.algoHighlight?.currentVertex === vertexId;
        if (isHighlighted) {
          ctx.beginPath(); ctx.arc(node.x, node.y, radius + 7, 0, 2 * Math.PI);
          ctx.fillStyle = "rgba(200,54,26,0.12)"; ctx.fill();
        }
        if (isCurrent) {
          ctx.beginPath(); ctx.arc(node.x, node.y, radius + 10, 0, 2 * Math.PI);
          ctx.strokeStyle = T.amber; ctx.lineWidth = 3; ctx.stroke();
        } else if (isFrontier) {
          ctx.beginPath(); ctx.arc(node.x, node.y, radius + 8, 0, 2 * Math.PI);
          ctx.strokeStyle = T.amber + "AA"; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
          ctx.stroke(); ctx.setLineDash([]);
        } else if (isVisited) {
          ctx.beginPath(); ctx.arc(node.x, node.y, radius + 6, 0, 2 * Math.PI);
          ctx.strokeStyle = T.green + "AA"; ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = componentColor ? componentColor : degreeFill ? degreeFill
          : isDrag ? T.accent : isHighlighted ? T.accent : dim ? "#D4D7DC" : "#3E6489";
        ctx.fill();
        ctx.strokeStyle = isHighlighted ? "rgba(200,54,26,0.9)"
          : "rgba(30,50,70," + (dim ? "0.2" : "0.5") + ")";
        ctx.lineWidth = isHighlighted ? 2.5 : 1.5; ctx.stroke();
        const emphasized = isHighlighted
          || graphIdentifiersEqual(emphasis.hoverVertexId, node.id);
        if (!dim && shouldShowVertexLabel({
          zoom: frame.zoomScale, vertexCount: verts.length, emphasized,
        })) {
          ctx.font = isHighlighted
            ? "600 11px 'Source Code Pro', ui-monospace, monospace"
            : "10px 'Source Code Pro', ui-monospace, monospace";
          ctx.fillStyle = isHighlighted ? T.accent : T.textDim;
          ctx.textAlign = "center";
          ctx.fillText(String(node.id), node.x, node.y - (radius + 10));
        }
      });

      return { keepAnimating: forceActive, alpha: nextAlpha, forceDiagnostics };
    },

    hitTest(hitInput) {
      assertAlive();
      const { phase, x, y, zoomScale, input, emphasis, encodings, services, simulation } = hitInput;
      const nodes = simulation.nodes;
      const nodeHit = hitNode(nodes, x, y, { zoom: zoomScale, radiusForNode: services.radiusForNode });
      if (phase === "down") {
        if (nodeHit) {
          return {
            kind: "vertex", vertexId: nodeHit.id, dragVertexId: nodeHit.id,
            selection: { type: "vertex", id: nodeHit.id, toggle: true },
            clearSelection: false, startPan: false,
            hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
            info: undefined,
          };
        }
        if (input.viewMode === "hypergraph") {
          const tubeHit = hitHyperedgeTube(input.hyperedges, nodes, x, y, {
            zoom: zoomScale, ...tubeHitOptions(nodes, emphasis),
          });
          if (tubeHit) {
            return {
              kind: "hyperedge", hyperedgeId: tubeHit.hyperedge.id,
              selection: { type: "hyperedge", id: tubeHit.hyperedge.id, toggle: true },
              clearSelection: false, startPan: false,
              hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
              info: undefined,
            };
          }
        }
        return {
          kind: "none", selection: null, clearSelection: true, startPan: true,
          hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
          info: undefined,
        };
      }
      // Hover phase.
      if (nodeHit) {
        return {
          kind: "vertex", vertexId: nodeHit.id, selection: null,
          clearSelection: false, startPan: false,
          hover: { vertexId: nodeHit.id, hyperedgeId: null, cell: null },
          info: buildVertexHoverInfo({
            vertexId: nodeHit.id,
            hyperedges: input.hyperedges,
            degreeMap: encodings.degreeMap,
            degreeEncodingsAvailable: encodings.degreeEncodingsAvailable,
            membershipLabel: "in: ",
          }),
        };
      }
      if (input.viewMode === "hypergraph") {
        const tubeHit = hitHyperedgeTube(input.hyperedges, nodes, x, y, {
          zoom: zoomScale, ...tubeHitOptions(nodes, emphasis),
        });
        if (tubeHit) {
          return {
            kind: "hyperedge", hyperedgeId: tubeHit.hyperedge.id, selection: null,
            clearSelection: false, startPan: false,
            hover: { vertexId: null, hyperedgeId: tubeHit.hyperedge.id, cell: null },
            info: buildHyperedgeHoverInfo({
              hyperedge: tubeHit.hyperedge,
              metadataEntries: hyperedgeMetadata(tubeHit.hyperedge),
              partial: services.partialFor(tubeHit.hyperedge),
            }),
          };
        }
      }
      return {
        kind: "none", selection: null, clearSelection: false, startPan: false,
        hover: { vertexId: null, hyperedgeId: null, cell: null }, info: null,
      };
    },

    legend() {
      return { items: [] };
    },

    caption(context) {
      if (context.viewMode !== "hypergraph") {
        return "Line Graph edges connect vertices that share a hyperedge (derived projection); dots are vertices.";
      }
      return "Each tube connects the displayed member vertices of one hyperedge (minimum spanning tree of displayed member positions); area inside a tube bend is not membership. Select or hover a tube to ring its displayed members.";
    },

    captionNotes(context) {
      return context.viewMode === "hypergraph" && context.options.coMembership
        ? ["Co-membership lines are a derived projection, not hyperedges."] : [];
    },

    hint() {
      return "scroll=zoom · drag canvas=pan · drag node=move · click=select";
    },

    cornerLabel(context) {
      return context.viewMode !== "hypergraph"
        ? "edges=co-membership · dots=vertices" : "tubes=hyperedges · dots=vertices";
    },

    emptySelectionHint() {
      return "Click a node or\ntube to inspect";
    },

    updatePreviewNotice() {
      return "Pending comparison preview · unchanged (gray) · inserted (green) · deleted (red, dashed) · replaced / same-ID changed (amber). Deleted tubes retain old memberships; replaced tubes show proposed memberships.";
    },

    invalidate() {
      tubeCache.clear();
    },

    dispose() {
      disposed = true;
      tubeCache = new Map();
    },
  };
}

export const tubesRepresentation = Object.freeze({
  id: "tubes",
  label: "Tubes",
  contractVersion: 1,
  order: 10,
  default: true,
  capabilities: Object.freeze({
    exactIncidence: false,
    ordering: false,
    vertexColorEncodings: true,
    vertexSizeEncoding: true,
    coMembershipOverlay: true,
    forceLayout: true,
    nodeDragging: true,
    traversalHighlight: true,
    updatePreviewSemanticColors: true,
    legacyLineGraph: true,
  }),
  controls: Object.freeze([Object.freeze({
    id: "coMembership",
    kind: "checkbox",
    placement: "after-encodings",
    label: "Co-membership projection lines (derived, not hyperedges)",
    defaultValue: false,
    inactiveNote: "Co-membership projection lines are available in Tubes only",
    inactiveNoteActiveSuffix: " (currently on there)",
  })]),
  create: createTubesInstance,
});
