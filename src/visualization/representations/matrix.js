// Incidence-matrix representation (Viz V2 exact view + V2-R01/R03 zoom-
// aware density, M1 module). Exact mode: a filled cell means displayed
// membership. When effective on-screen cells fall under 2 CSS px the view
// demotes to neutral density blocks (occupied proportion only; identity,
// individual membership, and update state unavailable) and clicking does
// not select. Zooming back in restores exact cells. This module owns
// preparation (layout + density aggregation), drawing, hit semantics,
// legend, caption, and notices; geometry helpers are the shared
// previewGeometry.js utilities. It does not import any other
// representation module (the ordering control descriptor is deliberately
// duplicated; the registry rejects conflicting shared-control definitions).

import {
  hitMatrixCell,
  matrixAxisLabelsVisible,
  matrixCellRect,
  matrixDensityBlocks,
  matrixDensityFill,
  matrixDensityPerBlock,
  matrixLayout,
  matrixRenderMode,
} from "../previewGeometry.js";
import { graphIdentifiersEqual } from "../../utils/graphIdentifiers.js";

function createMatrixInstance() {
  let disposed = false;
  let cachedKey = null;
  let cachedLayout = null;

  function assertAlive() {
    if (disposed) throw new Error("matrix representation instance is disposed");
  }

  return {
    prepare(input) {
      assertAlive();
      const key = [input.hyperedges, input.vertices, input.width, input.height,
        input.options?.ordering ?? "source"];
      if (!cachedKey || !key.every((value, index) => value === cachedKey[index])) {
        cachedLayout = matrixLayout({
          vertices: input.vertices,
          hyperedges: input.hyperedges,
          width: input.width,
          height: input.height,
          order: input.options?.ordering ?? "source",
        });
        cachedKey = key;
      }
      const layout = cachedLayout;
      // V2-R01: exact/density is decided on effective on-screen cell size
      // (layout cellSize * zoom), so zooming in restores exact cells and
      // zooming out demotes them; DPR is excluded by design (see
      // previewGeometry effectiveMatrixCellPx).
      const densityMode = matrixRenderMode(layout.cellSize, input.zoomScale) === "density";
      const labelsVisible = matrixAxisLabelsVisible(layout, input.zoomScale);
      const densityBlocks = densityMode ? matrixDensityBlocks(layout, 4, input.zoomScale) : [];
      return {
        layout,
        densityBlocks,
        flags: { densityMode, labelsVisible, transposed: layout.transposed },
      };
    },

    draw(frame) {
      assertAlive();
      const { ctx, prepared, emphasis, theme: T, services, zoomScale } = frame;
      const layoutData = prepared.layout;
      const densityMode = prepared.flags.densityMode;
      const { cellSize, originX, originY, rows, cols } = layoutData;
      if (!rows.length || !cols.length || !(cellSize > 0)) return { keepAnimating: false };
      const rowIsHyperedge = layoutData.transposed;
      const emphasizedRow = rowIsHyperedge
        ? (emphasis.selectedHyperedgeId ?? emphasis.hoverHyperedgeId)
        : (emphasis.selectedVertexId ?? emphasis.hoverVertexId ?? emphasis.searchHitVertexId);
      const emphasizedCol = rowIsHyperedge
        ? (emphasis.selectedVertexId ?? emphasis.hoverVertexId ?? emphasis.searchHitVertexId)
        : (emphasis.selectedHyperedgeId ?? emphasis.hoverHyperedgeId);
      // Selection/hover bands (exact mode only: in density mode a band
      // would purport to locate an individual row/column that is not
      // resolvable at this size).
      if (!densityMode) {
        ctx.fillStyle = "rgba(200,54,26,0.08)";
        rows.forEach((entry, i) => {
          if (emphasizedRow != null && graphIdentifiersEqual(entry.id, emphasizedRow)) {
            ctx.fillRect(originX, originY + i * cellSize, cellSize * cols.length, cellSize);
          }
        });
        cols.forEach((entry, j) => {
          if (emphasizedCol != null && graphIdentifiersEqual(entry.id, emphasizedCol)) {
            ctx.fillRect(originX + j * cellSize, originY, cellSize, cellSize * rows.length);
          }
        });
      }
      if (!densityMode && cellSize * zoomScale >= 4) {
        ctx.strokeStyle = "rgba(40,52,64,0.12)"; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let j = 0; j <= cols.length; j += 1) {
          ctx.moveTo(originX + j * cellSize, originY);
          ctx.lineTo(originX + j * cellSize, originY + cellSize * rows.length);
        }
        for (let i = 0; i <= rows.length; i += 1) {
          ctx.moveTo(originX, originY + i * cellSize);
          ctx.lineTo(originX + cellSize * cols.length, originY + i * cellSize);
        }
        ctx.stroke();
      }
      if (densityMode) {
        // Unresolved density: aggregated blocks only, neutral palette,
        // alpha = occupied proportion of the block (V2-R03). No per-cell
        // rect, identity color, or update-state color is drawn.
        for (const block of prepared.densityBlocks) {
          ctx.fillStyle = matrixDensityFill(block.density);
          ctx.fillRect(block.x, block.y, block.width, block.height);
        }
      } else {
        for (const cell of layoutData.cells) {
          const emphasized = emphasis.highlightHyperedges.has(String(cell.hyperedgeId))
            && emphasis.highlightVertices.has(String(cell.vertexId));
          const dimmed = emphasis.anySelect && !emphasized;
          ctx.fillStyle = dimmed ? "#D4D7DC"
            : services.hyperedgeColorFor({ id: cell.hyperedgeId });
          const rect = matrixCellRect(cell); // contained in cell, never inflated
          ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        }
      }
      if (emphasis.hoverCell && !densityMode) {
        const row = rows.findIndex(entry => graphIdentifiersEqual(
          entry.id, layoutData.transposed ? emphasis.hoverCell.hyperedgeId : emphasis.hoverCell.vertexId,
        ));
        const col = cols.findIndex(entry => graphIdentifiersEqual(
          entry.id, layoutData.transposed ? emphasis.hoverCell.vertexId : emphasis.hoverCell.hyperedgeId,
        ));
        if (row >= 0 && col >= 0) {
          ctx.strokeStyle = T.accent; ctx.lineWidth = 2;
          ctx.strokeRect(originX + col * cellSize, originY + row * cellSize, cellSize, cellSize);
        }
      }
      // Axis labels: suppressed outright in effective density mode / tiny
      // layout cells; otherwise decluttered and maxWidth-bounded.
      if (prepared.flags.labelsVisible) {
        ctx.font = "10px 'Source Code Pro', ui-monospace, monospace";
        ctx.fillStyle = T.textDim;
        rows.forEach((entry, i) => {
          const emphasized = emphasizedRow != null && graphIdentifiersEqual(entry.id, emphasizedRow);
          if (!emphasized && i % layoutData.rowLabelStep !== 0) return;
          ctx.textAlign = "right";
          ctx.fillText(String(entry.id), originX - 6, originY + i * cellSize + cellSize / 2 + 3,
            Math.max(8, originX - 10));
        });
        cols.forEach((entry, j) => {
          const emphasized = emphasizedCol != null && graphIdentifiersEqual(entry.id, emphasizedCol);
          if (!emphasized && j % layoutData.colLabelStep !== 0) return;
          ctx.save();
          ctx.translate(originX + j * cellSize + cellSize / 2, originY - 6);
          ctx.rotate(-Math.PI / 4);
          ctx.textAlign = "left";
          ctx.fillText(String(entry.id), 0, 0, Math.max(8, (originY - 12) * Math.SQRT2));
          ctx.restore();
        });
      }
      ctx.font = "600 11px 'Source Sans 3', system-ui, sans-serif";
      ctx.fillStyle = T.textDim; ctx.textAlign = "left";
      ctx.fillText(layoutData.transposed
        ? "rows = hyperedges · columns = vertices"
        : "rows = vertices · columns = hyperedges", originX, 16);
      return { keepAnimating: false };
    },

    hitTest(hitInput) {
      assertAlive();
      const { phase, x, y, prepared, input, services, zoomScale, emphasis } = hitInput;
      const layoutData = prepared.layout;
      const densityMode = prepared.flags.densityMode;
      const cell = hitMatrixCell(layoutData, x, y);
      if (phase === "down") {
        if (densityMode) {
          // Individual membership is unresolved at this effective size:
          // clicking must not select an arbitrary vertex/hyperedge and
          // must not clear an existing selection either. Pan only.
          return {
            kind: "density", selection: null, clearSelection: false, startPan: true,
            hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
            info: undefined,
          };
        }
        if (cell) {
          return {
            kind: "cell", vertexId: cell.vertexId, hyperedgeId: cell.hyperedgeId, cell,
            selection: { type: "hyperedge", id: cell.hyperedgeId, toggle: true },
            clearSelection: false, startPan: false,
            hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell },
            info: undefined,
          };
        }
        return {
          kind: "none", selection: null, clearSelection: true, startPan: true,
          hover: { vertexId: emphasis.hoverVertexId, hyperedgeId: emphasis.hoverHyperedgeId, cell: null },
          info: undefined,
        };
      }
      if (densityMode) {
        if (!cell) {
          return {
            kind: "none", selection: null, clearSelection: false, startPan: false,
            hover: { vertexId: null, hyperedgeId: null, cell: null }, info: null,
          };
        }
        const perBlock = matrixDensityPerBlock(layoutData.cellSize, 4, zoomScale);
        const block = prepared.densityBlocks.find(candidate =>
          candidate.blockRow === Math.floor(cell.row / perBlock)
          && candidate.blockCol === Math.floor(cell.col / perBlock));
        return {
          kind: "density", selection: null, clearSelection: false, startPan: false,
          hover: { vertexId: null, hyperedgeId: null, cell: null },
          info: {
            title: "Density view",
            lines: [
              "individual membership not resolvable at this size",
              block
                ? `${block.count} of ${block.capacity} cells in this block occupied (${Math.round(block.density * 100)}%)`
                : "no displayed memberships in this block",
              "aggregate only: no individual membership or update state in density mode",
              "zoom in, reduce preview, or use lists/search to inspect",
            ],
          },
        };
      }
      if (!cell) {
        return {
          kind: "none", selection: null, clearSelection: false, startPan: false,
          hover: { vertexId: null, hyperedgeId: null, cell: null }, info: null,
        };
      }
      const hyperedge = input.hyperedges.find(
        candidate => graphIdentifiersEqual(candidate.id, cell.hyperedgeId),
      );
      const partial = hyperedge ? services.partialFor(hyperedge) : null;
      return {
        kind: "cell", vertexId: cell.vertexId, hyperedgeId: cell.hyperedgeId, cell,
        selection: null, clearSelection: false, startPan: false,
        hover: { vertexId: cell.vertexId, hyperedgeId: cell.hyperedgeId, cell },
        info: {
          title: `${cell.vertexId} × ${cell.hyperedgeId}`,
          lines: [
            cell.member ? "displayed member: yes" : "displayed member: no",
            ...(partial?.partial
              ? [`hyperedge partially displayed: ${partial.displayed} of ${partial.total} members`]
              : []),
          ],
        },
      };
    },

    legend(context) {
      if (context.prepared?.flags.densityMode) {
        return {
          items: [{
            kind: "text",
            text: "density blocks (neutral grey) aggregate displayed memberships; darker = larger proportion of the block's cells occupied; individual membership, hyperedge identity and update state are not available in density mode",
          }, ...(context.presentSemantics?.length ? [{
            kind: "text",
            text: "update-state colors are unavailable in density mode; zoom in to exact cells or use lists/search",
          }] : [])],
          suppressIdentityLegend: true,
          suppressSemanticLegend: true,
        };
      }
      return {
        items: [{
          kind: "text",
          text: "filled cell = displayed incidence"
            + (context.prepared?.layout?.transposed ? " (transposed: rows are hyperedges)" : ""),
        }],
      };
    },

    caption(context) {
      const { densityMode, labelsVisible, transposed } = context.prepared?.flags ?? {};
      if (densityMode) {
        return "Incidence matrix density view: effective on-screen cells are under 2 CSS px at the current zoom, so displayed memberships are aggregated into neutral density blocks (darker = larger proportion of a block's cells occupied) and individual membership, hyperedge identity and update state are not resolvable in density mode. Axis labels are suppressed; hover reports block aggregates only and clicking does not select. Zoom in until cells reach 2 CSS px, reduce the preview, or use lists/search to inspect exact membership."
          + (transposed
            ? " Transposed because displayed hyperedges outnumber displayed vertices (rows are hyperedges, columns are vertices)."
            : " Rows are vertices, columns are hyperedges.");
      }
      return "Incidence matrix: a filled cell means the vertex is a displayed member of the hyperedge"
        + (transposed
          ? "; transposed because displayed hyperedges outnumber displayed vertices (rows are hyperedges, columns are vertices)"
          : " (rows are vertices, columns are hyperedges)")
        + ". Clicking a cell selects its hyperedge."
        + (context.prepared?.layout && !labelsVisible
          ? " Axis labels are suppressed at this cell size; hover still identifies cells." : "");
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

    hint(context) {
      return context.prepared?.flags.densityMode
        ? "scroll=zoom · drag canvas=pan · density view: use lists/search to select"
        : "scroll=zoom · drag canvas=pan · click cell=select hyperedge · hover=inspect cell";
    },

    cornerLabel(context) {
      return context.prepared?.flags.densityMode
        ? "density view: individual membership not resolvable at this size"
        : "filled cell = displayed incidence";
    },

    emptySelectionHint(context) {
      // M1-R04: density mode has no clickable individual cells; directing
      // the user to click one would contradict aggregate-only semantics.
      return context?.prepared?.flags?.densityMode
        ? "Density view: use the lists/search,\nor zoom in to exact cells to inspect"
        : "Click a cell to\ninspect its hyperedge";
    },

    updatePreviewNotice(context) {
      return context.prepared?.flags.densityMode
        ? "Pending comparison preview · neutral density blocks aggregate displayed memberships of the preview collection (darker = larger occupied proportion per block); update-state colors, hyperedge identity and individual membership are unavailable in density mode — no added/removed state is shown. Zoom in to exact cells to see update-state colors. Degree encodings are disabled."
        : "Pending comparison preview · cells carry hyperedge update-state colors (unchanged gray · inserted green · deleted red · replaced / same-ID changed amber); filled cells show displayed incidence of the preview collection. Degree encodings are disabled.";
    },

    invalidate() {
      cachedKey = null;
      cachedLayout = null;
    },

    dispose() {
      disposed = true;
      cachedKey = null;
      cachedLayout = null;
    },
  };
}

export const matrixRepresentation = Object.freeze({
  id: "matrix",
  label: "Matrix",
  contractVersion: 1,
  order: 30,
  capabilities: Object.freeze({
    exactIncidence: true,
    ordering: true,
    vertexColorEncodings: false,
    vertexSizeEncoding: false,
    coMembershipOverlay: false,
    forceLayout: false,
    nodeDragging: false,
    traversalHighlight: false,
    updatePreviewSemanticColors: true,
    legacyLineGraph: false,
  }),
  controls: Object.freeze([Object.freeze({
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
  })]),
  encodingNote: "Matrix cells use hyperedge identity/update colors; vertex color and size encodings are not shown in Matrix.",
  colorEncodingDisabledTitle: "Matrix cells use hyperedge identity/update colors; vertex color encodings are not shown in Matrix.",
  sizeEncodingDisabledTitle: "Vertex size encoding is not shown in Matrix.",
  create: createMatrixInstance,
});
