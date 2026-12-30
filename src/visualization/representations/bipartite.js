// Bipartite incidence representation (Viz V2 exact view, M1 module):
// displayed vertices (circles) and displayed hyperedges (rounded squares)
// with one line per displayed incidence. No line means not a displayed
// member. Layout/geometry/hit-testing come from the shared
// previewGeometry.js utilities; this module owns preparation (layout
// caching), drawing, hit semantics, legend, caption, and notices.

import {
  bipartiteHyperedgeHalfSide,
  bipartiteLayout,
  bipartiteStrokeWidth,
  bipartiteVertexDrawRadius,
  BIPARTITE_HYPEREDGE_CORNER_RADIUS,
  buildHyperedgeHoverInfo,
  buildVertexHoverInfo,
  hitBipartiteNode,
  resolveVertexFill,
} from "../previewGeometry.js";
import { graphIdentifiersEqual } from "../../utils/graphIdentifiers.js";
import { hyperedgeMetadata } from "../previewRuntime.js";

export const ORDERING_CONTROL = Object.freeze({
  id: "ordering",
  kind: "select",
  placement: "after-representation",
  invalidatesInteraction: true,
  label: "order",
  ariaLabel: "Exact view ordering",
  options: Object.freeze([
    Object.freeze({ value: "source", label: "Source order" }),
    Object.freeze({ value: "degree", label: "Displayed degree/size" }),
    Object.freeze({ value: "name", label: "Name" }),
  ]),
  defaultValue: "source",
});

function createBipartiteInstance() {
  let disposed = false;
  let cachedKey = null;
  let cachedPrepared = null;

  function assertAlive() {
    if (disposed) throw new Error("bipartite representation instance is disposed");
  }

  // Emphasis sets mirror the draw isHi computation exactly, so the hit
  // shape is the drawn shape in every selection/search/hover state.
  function hitOptions(emphasis, services) {
    const emphasizedVertexIds = new Set(emphasis.highlightVertices);
    if (emphasis.selectedVertexId != null) emphasizedVertexIds.add(String(emphasis.selectedVertexId));
    if (emphasis.hoverVertexId != null) emphasizedVertexIds.add(String(emphasis.hoverVertexId));
    const emphasizedHyperedgeIds = new Set(emphasis.highlightHyperedges);
    if (emphasis.selectedHyperedgeId != null) emphasizedHyperedgeIds.add(String(emphasis.selectedHyperedgeId));
    if (emphasis.hoverHyperedgeId != null) emphasizedHyperedgeIds.add(String(emphasis.hoverHyperedgeId));
    return {
      radiusForVertex: node => services.radiusForNode(node),
      emphasizedVertexIds,
      emphasizedHyperedgeIds,
    };
  }

  return {
    prepare(input) {
      assertAlive();
      const key = [input.hyperedges, input.vertices, input.width, input.height,
        input.options?.ordering ?? "source"];
      if (cachedKey && key.every((value, index) => value === cachedKey[index])) {
        return cachedPrepared;
      }
      const layout = bipartiteLayout({
        vertices: input.vertices,
        hyperedges: input.hyperedges,
        width: input.width,
        height: input.height,
        order: input.options?.ordering ?? "source",
      });
      cachedKey = key;
      cachedPrepared = { layout, flags: {} };
      return cachedPrepared;
    },

    draw(frame) {
      assertAlive();
      const { ctx, width: W, prepared, emphasis, encodings, theme: T, services } = frame;
      const layoutData = prepared.layout;
      ctx.font = "600 11px 'Source Sans 3', system-ui, sans-serif";
      ctx.fillStyle = T.textDim; ctx.textAlign = "center";
      ctx.fillText("Vertices", layoutData.vertexNodes[0]?.x ?? 80, 16);
      ctx.fillText("Hyperedges", layoutData.hyperedgeNodes[0]?.x ?? W - 80, 16);
      for (const link of layoutData.links) {
        const emphasized = emphasis.highlightHyperedges.has(String(link.hyperedgeId))
          && emphasis.highlightVertices.has(String(link.vertexId))
          || graphIdentifiersEqual(emphasis.hoverHyperedgeId, link.hyperedgeId)
          || graphIdentifiersEqual(emphasis.hoverVertexId, link.vertexId);
        const dimmed = emphasis.anySelect && !emphasized;
        ctx.beginPath(); ctx.moveTo(link.x1, link.y1); ctx.lineTo(link.x2, link.y2);
        ctx.strokeStyle = emphasized ? "rgba(200,54,26,0.85)"
          : dimmed ? "rgba(40,52,64,0.05)" : "rgba(40,52,64,0.35)";
        ctx.lineWidth = emphasized ? 2 : 1;
        ctx.stroke();
      }
      for (const node of layoutData.vertexNodes) {
        const vertexId = String(node.id);
        const isHighlighted = emphasis.highlightVertices.has(vertexId)
          || graphIdentifiersEqual(emphasis.selectedVertexId, node.id)
          || graphIdentifiersEqual(emphasis.hoverVertexId, node.id);
        const dim = emphasis.anySelect && !isHighlighted;
        const radius = bipartiteVertexDrawRadius(services.radiusForNode(node), isHighlighted);
        if (isHighlighted) {
          ctx.beginPath(); ctx.arc(node.x, node.y, radius + 5, 0, 2 * Math.PI);
          ctx.fillStyle = "rgba(200,54,26,0.12)"; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = isHighlighted ? T.accent : resolveVertexFill({
          colorMode: encodings.colorMode,
          componentColors: encodings.componentColors,
          degreeMap: encodings.degreeMap,
          minDegree: encodings.minDegree,
          maxDegree: encodings.maxDegree,
          vertexId,
          dim,
        });
        ctx.fill();
        ctx.strokeStyle = isHighlighted ? "rgba(200,54,26,0.9)" : "rgba(30,50,70,0.5)";
        ctx.lineWidth = bipartiteStrokeWidth("vertex", isHighlighted); ctx.stroke();
        if (isHighlighted || node.index % layoutData.vertexLabelStep === 0) {
          ctx.font = isHighlighted
            ? "600 11px 'Source Code Pro', ui-monospace, monospace"
            : "10px 'Source Code Pro', ui-monospace, monospace";
          ctx.fillStyle = isHighlighted ? T.accent : T.textDim; ctx.textAlign = "right";
          // maxWidth keeps long IDs inside the canvas instead of clipping.
          ctx.fillText(vertexId, node.x - radius - 6, node.y + 3,
            Math.max(8, node.x - radius - 10));
        }
      }
      for (const node of layoutData.hyperedgeNodes) {
        const isHighlighted = emphasis.highlightHyperedges.has(String(node.id))
          || graphIdentifiersEqual(emphasis.selectedHyperedgeId, node.id)
          || graphIdentifiersEqual(emphasis.hoverHyperedgeId, node.id);
        const dim = emphasis.anySelect && !isHighlighted;
        const color = services.hyperedgeColorFor(node.hyperedge);
        const half = bipartiteHyperedgeHalfSide(isHighlighted);
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(node.x - half, node.y - half, half * 2, half * 2,
            BIPARTITE_HYPEREDGE_CORNER_RADIUS);
        } else {
          ctx.rect(node.x - half, node.y - half, half * 2, half * 2);
        }
        ctx.fillStyle = dim ? "#D4D7DC" : color; ctx.fill();
        ctx.strokeStyle = isHighlighted ? "rgba(200,54,26,0.9)" : "rgba(30,50,70,0.45)";
        ctx.lineWidth = bipartiteStrokeWidth("hyperedge", isHighlighted); ctx.stroke();
        if (isHighlighted || node.index % layoutData.hyperedgeLabelStep === 0) {
          ctx.font = isHighlighted
            ? "600 11px 'Source Code Pro', ui-monospace, monospace"
            : "10px 'Source Code Pro', ui-monospace, monospace";
          ctx.fillStyle = isHighlighted ? T.accent : T.textDim; ctx.textAlign = "left";
          const semantic = services.semanticFor(node.hyperedge);
          ctx.fillText(String(node.id) + (semantic ? ` [${semantic}]` : ""),
            node.x + half + 6, node.y + 3, Math.max(8, W - node.x - half - 10));
        }
      }
      return { keepAnimating: false };
    },

    hitTest(hitInput) {
      assertAlive();
      const { phase, x, y, prepared, input, emphasis, encodings, services } = hitInput;
      const hit = hitBipartiteNode(prepared.layout, x, y, hitOptions(emphasis, services));
      if (phase === "down") {
        if (hit?.kind === "vertex") {
          return {
            kind: "vertex", vertexId: hit.id,
            selection: { type: "vertex", id: hit.id, toggle: true },
            clearSelection: false, startPan: false,
            hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
            info: undefined,
          };
        }
        if (hit?.kind === "hyperedge") {
          return {
            kind: "hyperedge", hyperedgeId: hit.id,
            selection: { type: "hyperedge", id: hit.id, toggle: true },
            clearSelection: false, startPan: false,
            hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
            info: undefined,
          };
        }
        return {
          kind: "none", selection: null, clearSelection: true, startPan: true,
          hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
          info: undefined,
        };
      }
      if (hit?.kind === "vertex") {
        return {
          kind: "vertex", vertexId: hit.id, selection: null,
          clearSelection: false, startPan: false,
          hover: { vertexId: hit.id, hyperedgeId: null, cell: null },
          info: buildVertexHoverInfo({
            vertexId: hit.id,
            hyperedges: input.hyperedges,
            degreeMap: encodings.degreeMap,
            degreeEncodingsAvailable: encodings.degreeEncodingsAvailable,
          }),
        };
      }
      if (hit?.kind === "hyperedge") {
        const hyperedge = input.hyperedges.find(
          candidate => graphIdentifiersEqual(candidate.id, hit.id),
        );
        return {
          kind: "hyperedge", hyperedgeId: hit.id, selection: null,
          clearSelection: false, startPan: false,
          hover: { vertexId: null, hyperedgeId: hit.id, cell: null },
          info: hyperedge ? buildHyperedgeHoverInfo({
            hyperedge,
            metadataEntries: hyperedgeMetadata(hyperedge),
            partial: services.partialFor(hyperedge),
          }) : null,
        };
      }
      return {
        kind: "none", selection: null, clearSelection: false, startPan: false,
        hover: { vertexId: null, hyperedgeId: null, cell: null }, info: null,
      };
    },

    legend() {
      return { items: [{ kind: "text", text: "○ vertex · ▢ hyperedge · line = displayed incidence" }] };
    },

    caption() {
      return "Bipartite incidence: each line connects a displayed vertex to a displayed hyperedge it belongs to. No line means not a displayed member.";
    },

    captionNotes(context) {
      const notes = [];
      if (context.options.ordering === "degree") {
        notes.push("Ordering is by displayed degree/size (bounded preview counts), not complete-graph degree.");
      }
      if (context.traversalHighlightPresent) {
        notes.push("Algorithm traversal highlight is drawn in Tubes only; this exact view shows displayed incidence (selection/search emphasis still applies).");
      }
      return notes;
    },

    hint() {
      return "scroll=zoom · drag canvas=pan · click vertex/hyperedge=select · hover=inspect";
    },

    cornerLabel() {
      return "circles=vertices · squares=hyperedges · lines=displayed incidence";
    },

    emptySelectionHint() {
      return "Click a vertex or\nhyperedge to inspect";
    },

    updatePreviewNotice() {
      return "Pending comparison preview · hyperedge squares carry update-state colors (unchanged gray · inserted green · deleted red · replaced / same-ID changed amber) with [state] labels; lines show displayed incidence of the preview collection. Degree encodings are disabled.";
    },

    invalidate() {
      cachedKey = null;
      cachedPrepared = null;
    },

    dispose() {
      disposed = true;
      cachedKey = null;
      cachedPrepared = null;
    },
  };
}

export const bipartiteRepresentation = Object.freeze({
  id: "bipartite",
  label: "Bipartite",
  contractVersion: 1,
  order: 20,
  capabilities: Object.freeze({
    exactIncidence: true,
    ordering: true,
    vertexColorEncodings: true,
    vertexSizeEncoding: true,
    coMembershipOverlay: false,
    forceLayout: false,
    nodeDragging: false,
    traversalHighlight: false,
    updatePreviewSemanticColors: true,
    legacyLineGraph: false,
  }),
  controls: Object.freeze([ORDERING_CONTROL]),
  create: createBipartiteInstance,
});
