import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { T, PALETTE } from "../theme.js";
import { UPDATE_PREVIEW_COLORS } from "../visualization/dynamicUpdatePreview.js";
import { vcmp } from "../utils/parsers.js";
import { DERIVED_STATUS } from "../utils/mappings.js";
import { createDerivedProductCache } from "../derived/derivedProductCache.js";
import { DERIVED_OPERATIONS } from "../derived/derivedOperations.js";
import { useAsyncDerivedProduct } from "../hooks/useAsyncDerivedProduct.js";
import {
  createGraphIdentifierMap,
  getGraphIdentifierValue,
  graphIdentifiersEqual,
} from "../utils/graphIdentifiers.js";
import {
  buildPreviewTopology,
  chooseForceStrategy,
  createInitialNodePositions,
  reheatForceState,
} from "../visualization/hypergraphLayout.js";
import {
  assignIdentityColors,
  buildIdentityLegend,
  computeVertexDegrees,
  degreeColor,
  degreeEndpoints,
  partialDisplayInfo,
  vertexRadiusForDegree,
} from "../visualization/previewGeometry.js";
import { buildVisualCoMembershipOverlay, selectLineGraphVisualEdges, prepareBoundedPreview } from "../visualization/previewRenderBudget.js";
import {
  computeCanvasBackingSize,
  createPreviewRafScheduler,
  hyperedgeMetadata,
  parsePreviewLimitInput,
  PREVIEW_LIMIT_MAX,
  PREVIEW_LIMIT_MIN,
  PREVIEW_SEARCH_MAX_LENGTH,
  resolvePreviewHyperedgeSearch,
  resolvePreviewSearch,
  shouldDisplayWeight,
} from "../visualization/previewRuntime.js";
import {
  createReadOnlyMapView,
  createReadOnlySetView,
  negotiateCapabilities,
  validateInteractionIntent,
  validateRepresentationInstance,
} from "../visualization/representations/contracts.js";
import {
  defaultRepresentationRegistry,
  resolveActiveRepresentation,
  resolveLegacyLineGraphRepresentation,
} from "../visualization/representations/registry.js";

// Viz host (M1 modular architecture). The host owns: canvas lifecycle and
// backing-store sizing, the render schedule, pan/zoom transform, node
// position state shared across views, selection/search coordination,
// representation switching, common controls, preview-budget enforcement
// (prepareBoundedPreview: 200 hyperedges / 1,000 vertices / 3,000
// memberships), lifecycle invalidation, interaction cleanup, and safe
// fallback when a representation is unavailable or fails. Representation
// modules (src/visualization/representations/) own preparation,
// geometry/layout, drawing, hit testing, capability/encoding
// declarations, legend, caption, and interaction semantics, reporting
// interaction back as intent descriptors. The host contains no
// per-representation conditionals: controls, legend, and encoding
// availability are driven by the registry and negotiated capabilities.
// See docs/CANDY_VIZ_MODULE_ARCHITECTURE.md.
//
// `representationRegistry` is a trusted-code seam (tests may pass a
// reduced/extended registry built from in-tree modules); App never passes
// it and there is no runtime plugin loading of any kind.
export default function Viz({
  hyperedges,
  vizLimit,
  setVizLimit,
  algoHighlight,
  componentColors,
  controlledViewMode,
  onViewModeChange,
  controlledLayout,
  onLayoutChange,
  controlledSearch,
  onSearchChange,
  resetSignal = 0,
  reheatSignal = 0,
  exportPngSignal = 0,
  onSelectionChange,
  graphVersion = 0,
  updateSemantics = null,
  totalVertexCount = null,
  representationRegistry = defaultRepresentationRegistry,
}) {
  const canvasRef = useRef(null); const containerRef = useRef(null); const stateRef = useRef(null);
  const schedulerRef = useRef(null); const requestDrawRef = useRef(() => false);
  const lastResetSignalRef = useRef(resetSignal);
  const lastReheatSignalRef = useRef(reheatSignal);
  const lastExportPngSignalRef = useRef(exportPngSignal);
  const [info, setInfo] = useState(null);
  const [selHE, setSelHE] = useState(null); const [selV, setSelV] = useState(null);
  const [zoom, setZoom] = useState(100);
  // Exact pan/zoom transform scale (zoom% above is its rounded display);
  // representations that decide resolvability on effective on-screen size
  // receive this exact value in their prepare input.
  const [zoomScale, setZoomScale] = useState(1);
  const [canvasSize, setCanvasSize] = useState({ width: 800, height: 520 });
  const [internalSearch, setInternalSearch] = useState("");
  const [hyperedgeSearch, setHyperedgeSearch] = useState("");
  const [customLimit, setCustomLimit] = useState("");
  const [customLimitError, setCustomLimitError] = useState("");
  const [internalLayout, setInternalLayout] = useState("force");
  // Encoding state (internal only; no new App props).
  const [colorMode, setColorMode] = useState("identity"); // "identity" | "component" | "degree"
  const [sizeByDegree, setSizeByDegree] = useState(false);
  const [hoverHE, setHoverHE] = useState(null);
  const [hoverV, setHoverV] = useState(null);
  // Representation selection is internal only, active only inside the
  // App-level Hypergraph view; never persisted or reported to App. The
  // legacy Line Graph view is rendered only by a module declaring the
  // legacyLineGraph capability (M1-R02), never by mere default status.
  const [representation, setRepresentation] = useState(
    () => representationRegistry.defaultModule()?.id ?? null,
  );
  // Shared module-option namespace (e.g. ordering, coMembership), seeded
  // from registry control defaults.
  const [moduleOptions, setModuleOptions] = useState(() => Object.fromEntries(
    representationRegistry.controls().map(control => [control.id, control.defaultValue]),
  ));
  const [hoverCell, setHoverCell] = useState(null);
  // Representations that threw at runtime are disabled for the session;
  // resolution falls back to the next safe module (never stale pixels).
  const [failedRepresentations, setFailedRepresentations] = useState([]);
  const [internalViewMode, setInternalViewMode] = useState("hypergraph"); // "hypergraph" | "linegraph"
  const previousGraphVersionRef = useRef(graphVersion);
  const search = controlledSearch ?? internalSearch;
  const layout = controlledLayout ?? internalLayout;
  const viewMode = controlledViewMode ?? internalViewMode;
  const setSearchValue = useCallback(value => {
    if (controlledSearch === undefined) setInternalSearch(value);
    onSearchChange?.(value);
  }, [controlledSearch, onSearchChange]);
  const setLayoutValue = useCallback(value => {
    if (controlledLayout === undefined) setInternalLayout(value);
    onLayoutChange?.(value);
  }, [controlledLayout, onLayoutChange]);
  const setViewModeValue = useCallback(value => {
    if (controlledViewMode === undefined) setInternalViewMode(value);
    onViewModeChange?.(value);
  }, [controlledViewMode, onViewModeChange]);

  // Preview-budget enforcement is host-owned: modules only ever receive
  // this bounded projection (200 / 1,000 / 3,000), never the full graph.
  const previewData = useMemo(() => prepareBoundedPreview(hyperedges, vizLimit), [hyperedges, vizLimit]);
  const he = previewData.hyperedges;
  const exactSelectedHyperedges = useMemo(() => hyperedges.slice(0, vizLimit), [hyperedges, vizLimit]);
  const topology = useMemo(() => buildPreviewTopology(he), [he]);
  const verts = topology.vertices;
  // Exact analytical projection belongs only to Line Graph mode.
  const [lineGraphCache] = useState(createDerivedProductCache);
  const lineGraphRequest = useAsyncDerivedProduct({
    enabled: viewMode === "linegraph",
    graphVersion,
    graphIdentity: exactSelectedHyperedges,
    operationType: DERIVED_OPERATIONS.LINE_GRAPH,
    hyperedges: exactSelectedHyperedges,
    cache: lineGraphCache,
  });
  const v2vProjection = lineGraphRequest.result;
  const lineGraphVisual = useMemo(() => selectLineGraphVisualEdges(
    v2vProjection.status === DERIVED_STATUS.COMPUTED ? v2vProjection.edges : [],
  ), [v2vProjection]);
  const coMembershipVisual = useMemo(() => buildVisualCoMembershipOverlay(he), [he]);
  // Exact degree over the COMPLETE graph, never the bounded preview.
  // Legend endpoints are complete-graph min/max over every vertex, not
  // just displayed ones.
  const degreeMap = useMemo(() => computeVertexDegrees(hyperedges), [hyperedges]);
  const { min: minDegree, max: maxDegree } = useMemo(() => degreeEndpoints(degreeMap), [degreeMap]);
  const identityColors = useMemo(() => assignIdentityColors(he.length, PALETTE), [he]);
  const identityLegend = useMemo(
    () => buildIdentityLegend(he, PALETTE, undefined, updateSemantics, UPDATE_PREVIEW_COLORS),
    [he, updateSemantics],
  );
  // componentColors carries Connected Components OR K-Core result colors
  // (useAlgorithms); without provenance the mode is "Algorithm result".
  const algorithmResultAvailable = Boolean(componentColors?.get && componentColors.size > 0);
  // During update preview the collection mixes proposed + deleted
  // hyperedges, so degree corresponds to neither graph: disable both
  // degree encodings rather than label a mixed degree as complete-graph.
  const degreeEncodingsAvailable = !updateSemantics;
  const effectiveColorMode = (colorMode === "component" && !algorithmResultAvailable)
    || (colorMode === "degree" && !degreeEncodingsAvailable)
    ? "identity" : colorMode;
  const effectiveSizeByDegree = sizeByDegree && degreeEncodingsAvailable;

  // Active representation: requested module inside Hypergraph view; for
  // the legacy Line Graph view only a legacyLineGraph-compatible module
  // is eligible (M1-R02). Removing/replacing/disabling the ordinary
  // default therefore cannot silently change Line Graph semantics, and
  // with no compatible module activeModule is null (explicit
  // unavailable state, cleared canvas) instead of an incidence view
  // mislabelled as Line Graph. App view state is never modified here.
  const activeModule = viewMode === "hypergraph"
    ? resolveActiveRepresentation(
      representationRegistry, representation, failedRepresentations,
    )
    : resolveLegacyLineGraphRepresentation(
      representationRegistry, failedRepresentations,
    );
  const lineGraphUnavailable = viewMode === "linegraph" && !activeModule;
  const effectiveRepresentation = activeModule?.id ?? null;
  const capabilities = useMemo(
    () => negotiateCapabilities(activeModule ?? { capabilities: {} }),
    [activeModule],
  );
  // Encoding availability is capability-negotiated: a representation that
  // does not render vertex encodings must not advertise them.
  const representationColorMode = capabilities.vertexColorEncodings
    ? effectiveColorMode : "identity";
  const representationSizeByDegree = capabilities.vertexSizeEncoding && effectiveSizeByDegree;
  const exactOrder = moduleOptions.ordering ?? "source";
  const showCoMembership = Boolean(moduleOptions.coMembership);
  // Co-membership projection lines are opt-in, default off, and only where
  // the active representation declares the overlay capability.
  const visualEdges = useMemo(() => viewMode === "linegraph" ? lineGraphVisual.edges
    : capabilities.coMembershipOverlay && showCoMembership ? coMembershipVisual.edges : [],
  [viewMode, lineGraphVisual, capabilities, showCoMembership, coMembershipVisual]);
  const componentLegendColors = useMemo(() => {
    if (!componentColors?.get) return [];
    return [...new Set(verts.map(v => componentColors.get(String(v))).filter(Boolean))];
  }, [componentColors, verts]);
  const presentSemantics = useMemo(() => {
    if (!updateSemantics) return [];
    return [...new Set(he.map(h => updateSemantics.get(h.id)).filter(Boolean))];
  }, [updateSemantics, he]);
  const radiusForNode = useCallback(node => representationSizeByDegree
    ? vertexRadiusForDegree(degreeMap.get(String(node.id)) ?? 0) : 8,
  [representationSizeByDegree, degreeMap]);
  const partialFor = useCallback(displayed => {
    const full = hyperedges.find(h => graphIdentifiersEqual(h.id, displayed.id));
    return partialDisplayInfo(displayed.vertices, full?.vertices ?? displayed.vertices);
  }, [hyperedges]);
  const hyperedgeColorMap = useMemo(() => new Map(he.map((h, index) => [
    String(h.id),
    UPDATE_PREVIEW_COLORS[updateSemantics?.get(h.id)] ?? identityColors[index] ?? "#9AA3AD",
  ])), [he, identityColors, updateSemantics]);
  // Detached, bounded, effectively immutable display projection handed
  // to modules (M1-R03): frozen copies carrying only display fields, so
  // no module receives mutable authoritative graph objects or nested
  // application metadata. Identity is stable per displayed array so
  // module layout caches keep working.
  const displayHyperedges = useMemo(() => Object.freeze(he.map(hyperedge => Object.freeze({
    id: hyperedge.id,
    vertices: Object.freeze([...(hyperedge.vertices ?? [])]),
    time: hyperedge.time ?? null,
    weight: hyperedge.weight,
  }))), [he]);
  const displayVertices = useMemo(() => Object.freeze([...verts]), [verts]);
  const displayedVertexIds = useMemo(
    () => new Set(verts.map(vertex => String(vertex))), [verts],
  );
  const displayedHyperedgeIds = useMemo(
    () => new Set(he.map(hyperedge => String(hyperedge.id))), [he],
  );
  const displayOptions = useMemo(
    () => Object.freeze({ ...moduleOptions }), [moduleOptions],
  );
  const moduleTheme = useMemo(() => Object.freeze({ ...T }), []);
  // Narrow host services handed to modules. Every service validates its
  // argument against the displayed projection (M1-R03): a module cannot
  // reach non-displayed graph data or application callbacks through
  // them, and returned values are primitives or frozen copies.
  // hyperedgeColorFor keeps the per-occurrence identity color when an
  // index is supplied (tube labels) and the id-keyed color otherwise.
  const semanticFor = useCallback(
    hyperedge => (hyperedge && displayedHyperedgeIds.has(String(hyperedge.id))
      ? updateSemantics?.get(hyperedge.id) : undefined),
    [updateSemantics, displayedHyperedgeIds],
  );
  const hyperedgeColorFor = useCallback((hyperedge, index) => {
    if (Number.isInteger(index) && index >= 0 && index < he.length) {
      return UPDATE_PREVIEW_COLORS[semanticFor(hyperedge)] ?? identityColors[index] ?? "#9AA3AD";
    }
    if (!hyperedge || !displayedHyperedgeIds.has(String(hyperedge.id))) return "#9AA3AD";
    return hyperedgeColorMap.get(String(hyperedge.id)) ?? "#9AA3AD";
  }, [semanticFor, identityColors, hyperedgeColorMap, he.length, displayedHyperedgeIds]);
  const guardedRadiusForNode = useCallback(node => (
    node && displayedVertexIds.has(String(node.id)) ? radiusForNode(node) : 8
  ), [radiusForNode, displayedVertexIds]);
  const guardedPartialFor = useCallback(displayed => {
    if (!displayed || !displayedHyperedgeIds.has(String(displayed.id))) {
      return Object.freeze({ partial: false, displayed: 0, total: 0 });
    }
    return Object.freeze({ ...partialFor(displayed) });
  }, [partialFor, displayedHyperedgeIds]);
  const services = useMemo(() => Object.freeze({
    hyperedgeColorFor,
    semanticFor,
    radiusForNode: guardedRadiusForNode,
    partialFor: guardedPartialFor,
    identityPaletteSize: PALETTE.length,
  }), [hyperedgeColorFor, semanticFor, guardedRadiusForNode, guardedPartialFor]);
  const searchHit = useMemo(() => resolvePreviewSearch(verts, search), [search, verts]);
  const hyperedgeSearchHits = useMemo(
    () => viewMode === "hypergraph" ? resolvePreviewHyperedgeSearch(he, hyperedgeSearch) : [],
    [he, hyperedgeSearch, viewMode],
  );
  const filteredHyperedgeList = hyperedgeSearch.trim() ? hyperedgeSearchHits : he;
  const forceStrategy = useMemo(() => chooseForceStrategy(verts.length), [verts.length]);
  const edgeOrdinals = useMemo(() => new Map(he.map((edge, index) => [edge, index])), [he]);
  const sortedVertices = useMemo(() => [...verts].sort(vcmp), [verts]);
  const selectedMembers = useMemo(() => new Set((he.find(h => graphIdentifiersEqual(h.id, selHE))?.vertices ?? []).map(String)), [he, selHE]);
  const [vertexPage, setVertexPage] = useState(0);
  const safeVertexPage = Math.min(vertexPage, Math.max(0, Math.ceil(sortedVertices.length / 100) - 1));

  // Selection/search emphasis coordination is host-owned and passed to
  // modules as read-only sets plus the raw selected/hovered/search ids.
  const emphasis = useMemo(() => {
    const selHeObj = selHE != null ? he.find(h => graphIdentifiersEqual(h.id, selHE)) : null;
    const searchedHyperedgeVertices = hyperedgeSearchHits.flatMap(hyperedge => hyperedge.vertices);
    const highlightVertices = new Set((selHeObj ? selHeObj.vertices
      : (selV != null ? [selV] : searchHit != null ? [searchHit] : searchedHyperedgeVertices)).map(String));
    const containing = vertexId => he
      .filter(h => h.vertices.map(String).includes(String(vertexId)))
      .map(h => String(h.id));
    const highlightHyperedges = selV != null ? new Set(containing(selV))
      : searchHit != null ? new Set(containing(searchHit))
        : selHE != null ? new Set([String(selHE)])
          : new Set(hyperedgeSearchHits.map(h => String(h.id)));
    // Read-only set views + frozen record (M1-R03): modules can test
    // membership but cannot mutate host emphasis state.
    return Object.freeze({
      highlightVertices: createReadOnlySetView(highlightVertices),
      highlightHyperedges: createReadOnlySetView(highlightHyperedges),
      anySelect: selHE != null || selV != null || searchHit != null
        || hyperedgeSearch.trim().length > 0,
      selectedVertexId: selV,
      selectedHyperedgeId: selHE,
      hoverVertexId: hoverV,
      hoverHyperedgeId: hoverHE,
      hoverCell: hoverCell ? Object.freeze({ ...hoverCell }) : null,
      searchHitVertexId: searchHit,
    });
  }, [he, selHE, selV, searchHit, hyperedgeSearch, hyperedgeSearchHits, hoverV, hoverHE, hoverCell]);
  // Algorithm-result colors and degrees are bounded to the displayed
  // projection and exposed as read-only map views (M1-R03). Degree
  // VALUES remain exact complete-graph degrees (host-computed above);
  // min/max are complete-graph endpoints. Modules never receive the
  // application-owned maps.
  const encodings = useMemo(() => Object.freeze({
    colorMode: representationColorMode,
    sizeByDegree: representationSizeByDegree,
    componentColors: createReadOnlyMapView(
      componentColors, verts.map(vertex => String(vertex)),
    ),
    degreeMap: createReadOnlyMapView(
      degreeMap, verts.map(vertex => String(vertex)),
    ),
    minDegree,
    maxDegree,
    degreeEncodingsAvailable,
  }), [representationColorMode, representationSizeByDegree, componentColors,
    degreeMap, minDegree, maxDegree, degreeEncodingsAvailable, verts]);

  const markRepresentationFailed = useCallback(id => {
    if (!id) return;
    setFailedRepresentations(previous => previous.includes(id) ? previous : [...previous, id]);
  }, []);

  // Instance lifecycle (M1-R01): instances are created and owned by an
  // effect, never during render. React StrictMode (development) replays
  // effects setup -> cleanup -> setup on the same mount; because each
  // setup creates a FRESH instance and each cleanup disposes exactly
  // the instance its setup created, replay can never resurrect a
  // disposed instance. Representation switches dispose the previous
  // module's instance in cleanup before the next setup; unmount
  // disposes the live instance. Render only reads the instance whose
  // module id matches the active module, so a stale instance is never
  // prepared/drawn/hit-tested after a switch.
  const [instanceState, setInstanceState] = useState(
    { moduleId: null, instance: null, error: null },
  );
  const instanceRef = useRef(null);
  useEffect(() => {
    if (!activeModule) {
      instanceRef.current = null;
      return undefined;
    }
    let instance = null;
    try {
      instance = activeModule.create();
      const validation = validateRepresentationInstance(instance);
      if (!validation.ok) {
        throw new Error(`invalid representation instance: ${validation.errors.join("; ")}`);
      }
    } catch (error) {
      // Creation/validation failure is isolated to this module: disable
      // it for the session and let resolution fall back (never stale).
      try { instance?.dispose(); } catch { /* isolated */ }
      setInstanceState({ moduleId: activeModule.id, instance: null, error });
      markRepresentationFailed(activeModule.id);
      return undefined;
    }
    instanceRef.current = instance;
    setInstanceState({ moduleId: activeModule.id, instance, error: null });
    return () => {
      try { instance.dispose(); } catch { /* dispose must be idempotent; ignore */ }
      if (instanceRef.current === instance) instanceRef.current = null;
    };
  }, [activeModule, markRepresentationFailed]);
  const instance = instanceState.moduleId === activeModule?.id
    ? instanceState.instance : null;
  const instanceError = instanceState.moduleId === activeModule?.id
    ? instanceState.error : null;

  // Module preparation (layout/geometry) over the bounded projection.
  // prepare() must be pure/idempotent for a given input (internal caching
  // is allowed); a throw disables the module instead of crashing the host.
  const prepareInput = useMemo(() => Object.freeze({
    hyperedges: displayHyperedges,
    vertices: displayVertices,
    width: canvasSize.width,
    height: canvasSize.height,
    zoomScale,
    options: displayOptions,
    viewMode,
  }), [displayHyperedges, displayVertices, canvasSize, zoomScale, displayOptions, viewMode]);
  const preparedState = useMemo(() => {
    if (!instance) return { prepared: null, error: instanceError };
    try {
      return { prepared: instance.prepare(prepareInput) ?? { flags: {} }, error: null };
    } catch (error) {
      return { prepared: null, error };
    }
  }, [instance, instanceError, prepareInput]);
  const prepared = preparedState.prepared;
  const moduleFailed = Boolean(preparedState.error);
  useEffect(() => {
    if (moduleFailed && activeModule) markRepresentationFailed(activeModule.id);
  }, [moduleFailed, activeModule, markRepresentationFailed]);
  // Keep the selector honest after a failure fallback: the checked radio
  // is the representation actually shown, not the disabled one.
  useEffect(() => {
    if (viewMode === "hypergraph" && activeModule
      && representation !== activeModule.id
      && (failedRepresentations.includes(representation)
        || !representationRegistry.isAvailable(representation))) {
      setRepresentation(activeModule.id);
    }
  }, [viewMode, activeModule, failedRepresentations, representation,
    representationRegistry]);

  const moduleContext = useMemo(() => Object.freeze({
    prepared,
    options: displayOptions,
    viewMode,
    updateSemanticsPresent: Boolean(updateSemantics),
    presentSemantics: Object.freeze([...presentSemantics]),
    traversalHighlightPresent: viewMode === "hypergraph"
      && Boolean(algoHighlight?.edgesUsed?.length || algoHighlight?.visitedVertices?.size),
  }), [prepared, displayOptions, viewMode, updateSemantics, presentSemantics, algoHighlight]);
  // Optional module text surfaces are read defensively: a throwing
  // legend/caption falls back to host text rather than breaking render.
  const safeModuleText = useCallback((method, fallback) => {
    if (!instance || typeof instance[method] !== "function") return fallback;
    try {
      const value = instance[method](moduleContext);
      return typeof value === "string" ? value : fallback;
    } catch {
      return fallback;
    }
  }, [instance, moduleContext]);
  const moduleLegend = useMemo(() => {
    if (!instance || typeof instance.legend !== "function") return { items: [] };
    try {
      const legend = instance.legend(moduleContext);
      return legend && Array.isArray(legend.items) ? legend : { items: [] };
    } catch {
      return { items: [] };
    }
  }, [instance, moduleContext]);
  const moduleCaption = safeModuleText("caption", "");
  const moduleCaptionNotes = useMemo(() => {
    if (!instance || typeof instance.captionNotes !== "function") return [];
    try {
      const notes = instance.captionNotes(moduleContext);
      return Array.isArray(notes) ? notes.filter(note => typeof note === "string") : [];
    } catch {
      return [];
    }
  }, [instance, moduleContext]);
  const moduleHint = safeModuleText("hint", "scroll=zoom · drag canvas=pan · click=select");
  const moduleCornerLabel = safeModuleText("cornerLabel", "");
  const moduleEmptySelectionHint = safeModuleText("emptySelectionHint", "Click to inspect");
  const moduleUpdateNotice = safeModuleText("updatePreviewNotice", "");

  useEffect(() => {
    if (viewMode === "hypergraph") return;
    setHyperedgeSearch("");
    setSelHE(null);
  }, [viewMode]);

  useEffect(() => {
    if (previousGraphVersionRef.current === graphVersion) return;
    previousGraphVersionRef.current = graphVersion;
    setSelHE(null);
    setSelV(null);
    setInfo(null);
    setSearchValue("");
    setHyperedgeSearch("");
    setHoverHE(null); setHoverV(null); setHoverCell(null);
  }, [graphVersion, setSearchValue]);

  // Transient interaction state (hover, tooltip, hover cell, drag/pan
  // gesture) must never cross graph-version, representation, ordering,
  // view, preview-boundary or canvas-size transitions. Intentional
  // selection is preserved separately (below) while still displayed.
  const clearTransientInteraction = useCallback(() => {
    setHoverHE(null); setHoverV(null); setHoverCell(null); setInfo(null);
    if (stateRef.current) { stateRef.current.drag = null; stateRef.current.pan = null; }
  }, []);
  useEffect(() => {
    clearTransientInteraction();
  }, [graphVersion, effectiveRepresentation, exactOrder, viewMode, vizLimit, canvasSize, clearTransientInteraction]);
  // Same-version graph replacement (pending-preview toggle, batch
  // preview, workspace restore with an equal version number) replaces
  // the displayed hyperedge array without changing graphVersion: hover,
  // tooltip, hover-cell and gesture state must not cross it either, and
  // the module is invalidated so no cached geometry crosses either.
  // Selection is validated separately below and survives only while its
  // entity is still displayed.
  const previousDisplayedRef = useRef(he);
  useEffect(() => {
    if (previousDisplayedRef.current === he) return;
    previousDisplayedRef.current = he;
    clearTransientInteraction();
    try { instanceRef.current?.invalidate?.("graph-replacement"); } catch { /* isolated */ }
  }, [he, clearTransientInteraction]);
  useEffect(() => {
    try { instanceRef.current?.invalidate?.("graph-version"); } catch { /* isolated */ }
  }, [graphVersion]);
  // Resolvability-mode transitions (e.g. matrix exact<->density as zoom
  // crosses its threshold) invalidate hover claims made in the other
  // mode. Selection and any in-progress pan are preserved.
  const densityMode = Boolean(prepared?.flags?.densityMode);
  const previousDensityModeRef = useRef(densityMode);
  useEffect(() => {
    if (previousDensityModeRef.current === densityMode) return;
    previousDensityModeRef.current = densityMode;
    setHoverHE(null); setHoverV(null); setHoverCell(null); setInfo(null);
  }, [densityMode]);
  // Selection emphasis survives representation/ordering switches, but a
  // selection whose entity leaves the displayed preview (limit shrink,
  // graph replacement) is cleared rather than emphasized invisibly.
  useEffect(() => {
    if (selHE != null && !he.some(h => graphIdentifiersEqual(h.id, selHE))) setSelHE(null);
    if (selV != null && !verts.some(v => graphIdentifiersEqual(v, selV))) setSelV(null);
  }, [he, verts, selHE, selV]);

  // Fall back to identity when the selected encoding becomes unavailable
  // (algorithm result cleared, or update preview disables degree).
  useEffect(() => {
    if (colorMode === "component" && !algorithmResultAvailable) setColorMode("identity");
    if (colorMode === "degree" && !degreeEncodingsAvailable) setColorMode("identity");
    if (sizeByDegree && !degreeEncodingsAvailable) setSizeByDegree(false);
  }, [colorMode, sizeByDegree, algorithmResultAvailable, degreeEncodingsAvailable]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const update = rectangle => {
      const width = Math.max(1, rectangle?.width || container.offsetWidth || 800);
      const height = Math.max(1, rectangle?.height || 520);
      setCanvasSize(current => current.width === width && current.height === height ? current : { width, height });
    };
    update(container.getBoundingClientRect());
    if (typeof ResizeObserver === "function") {
      const observer = new ResizeObserver(entries => update(entries[0]?.contentRect));
      observer.observe(container);
      return () => observer.disconnect();
    }
    const onResize = () => update(container.getBoundingClientRect());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Detached visual-relation and traversal projections (M1-R03):
  // bounded to displayed vertices, frozen copies / read-only views.
  const displayVisualEdges = useMemo(() => Object.freeze(visualEdges
    .filter(edge => displayedVertexIds.has(String(edge.u))
      && displayedVertexIds.has(String(edge.v)))
    .map(edge => Object.freeze({ u: edge.u, v: edge.v }))),
  [visualEdges, displayedVertexIds]);
  const displayAlgoHighlight = useMemo(() => {
    if (!algoHighlight) return null;
    const displayed = id => displayedVertexIds.has(String(id));
    return Object.freeze({
      edgesUsed: Object.freeze((algoHighlight.edgesUsed ?? [])
        .filter(edge => displayed(edge.from) && displayed(edge.to))
        .map(edge => Object.freeze({ from: edge.from, to: edge.to }))),
      visitedVertices: createReadOnlySetView(
        algoHighlight.visitedVertices,
        [...displayedVertexIds].filter(id => algoHighlight.visitedVertices?.has(id)),
      ),
      frontierVertices: createReadOnlySetView(
        algoHighlight.frontierVertices,
        [...displayedVertexIds].filter(id => algoHighlight.frontierVertices?.has(id)),
      ),
      currentVertex: algoHighlight.currentVertex != null
        && displayed(algoHighlight.currentVertex)
        ? algoHighlight.currentVertex : null,
    });
  }, [algoHighlight, displayedVertexIds]);
  // Spatial simulation frame: node POSITIONS are the one intentionally
  // mutable, narrowly scoped state (host-owned, shared across views);
  // the map handed to modules is a detached copy so adding/removing
  // entries cannot corrupt host state, and every other field is a
  // frozen copy/view. Alpha/diagnostics return via the draw result.
  const buildSimulationFrame = useCallback(state => Object.freeze({
    nodes: new Map(state.nodes),
    topology: Object.freeze({
      hyperedges: topology.hyperedges,
      counts: Object.freeze({ ...topology.counts }),
    }),
    alpha: state.alpha,
    dragId: state.drag?.id ?? null,
    layout,
    visualEdges: displayVisualEdges,
    algoHighlight: displayAlgoHighlight,
    forceDiagnostics: Object.freeze({ ...(state.forceDiagnostics ?? {}) }),
  }), [topology, layout, displayVisualEdges, displayAlgoHighlight]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const sizing = computeCanvasBackingSize(canvasSize.width, canvasSize.height, window.devicePixelRatio || 1);
    const W = sizing.cssWidth, H = sizing.cssHeight;
    if (canvas.width !== sizing.backingWidth) canvas.width = sizing.backingWidth;
    if (canvas.height !== sizing.backingHeight) canvas.height = sizing.backingHeight;
    canvas.style.height = H + "px";
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Merge into the existing simulation rather than rebuilding it from
    // scratch on every data change. A batch update (add/remove a vertex or
    // hyperedge) should nudge the existing visualization, not replace it:
    // vertices that were already on the canvas keep their position, and
    // the user's current pan/zoom is left alone. A full re-init only
    // happens on first mount or when the person explicitly picks a
    // different layout. Node-position state is host-owned because it is
    // shared across representations and the legacy Line Graph view.
    const prev = stateRef.current;
    const isFreshLayout = !prev || prev.layoutKind !== layout || !(prev.nodes instanceof Map);
    const graphChanged = prev?.graph !== he;
    const placed = createInitialNodePositions(verts, W, H, layout);
    const nodes = isFreshLayout ? placed : createGraphIdentifierMap();
    if (!isFreshLayout) {
      verts.forEach(v => {
        nodes.set(v, getGraphIdentifierValue(prev.nodes, v) ?? getGraphIdentifierValue(placed, v));
      });
    }

    // Selection/search/highlight updates recreate this drawing effect, but
    // must not cancel the pointer gesture that caused the UI update. Carry an
    // interaction only while it still belongs to the exact graph/layout/view;
    // graph replacement also validates away a removed dragged vertex.
    const interactionCompatible = !graphChanged
      && prev?.layoutKind === layout
      && prev?.viewMode === viewMode
      && prev?.representation === effectiveRepresentation
      && prev?.exactOrder === exactOrder
      && prev?.vizLimit === vizLimit;
    const drag = interactionCompatible
      && prev.drag
      && getGraphIdentifierValue(nodes, prev.drag.id)
      ? prev.drag
      : null;
    const pan = interactionCompatible ? prev.pan : null;

    stateRef.current = {
      nodes,
      transform: prev?.transform ?? { x: 0, y: 0, s: 1 },
      drag,
      pan,
      alpha: isFreshLayout
        ? (layout === "force" ? 1 : 0)
        : graphChanged && layout === "force" ? Math.max(prev.alpha, 0.3) : prev.alpha,
      layoutKind: layout,
      viewMode,
      representation: effectiveRepresentation,
      exactOrder,
      vizLimit,
      graph: he,
      forceDiagnostics: prev?.forceDiagnostics ?? { strategy: forceStrategy, repulsionWork: 0, attractionWork: 0 },
    };

    function draw() {
      if (!stateRef.current) return false;
      const s = stateRef.current, t = s.transform;
      ctx.setTransform(sizing.dpr, 0, 0, sizing.dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      if (!instance || !prepared) {
        // Safe fallback: cleared canvas plus an explicit message; stale
        // pixels from a failed/unavailable representation are never
        // presented as current. The HTML notice beside the canvas says
        // the same for assistive technology. While the effect-owned
        // instance is being created for a healthy module, clear only.
        if (activeModule && !moduleFailed) return false;
        ctx.font = "13px 'Source Sans 3', system-ui, sans-serif";
        ctx.fillStyle = T.textDim; ctx.textAlign = "center";
        ctx.fillText(
          lineGraphUnavailable
            ? "Line Graph representation unavailable."
            : activeModule
              ? `${activeModule.label} representation unavailable.`
              : "No visualization representation is available.",
          W / 2, H / 2,
        );
        return false;
      }
      ctx.save(); ctx.translate(t.x, t.y); ctx.scale(t.s, t.s);
      const simulation = buildSimulationFrame(s);
      let result;
      try {
        result = instance.draw(Object.freeze({
          ctx,
          width: W,
          height: H,
          prepared,
          input: prepareInput,
          emphasis,
          encodings,
          theme: moduleTheme,
          services,
          simulation,
          zoomScale: t.s,
        }));
      } catch {
        ctx.restore();
        ctx.setTransform(sizing.dpr, 0, 0, sizing.dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.font = "13px 'Source Sans 3', system-ui, sans-serif";
        ctx.fillStyle = T.textDim; ctx.textAlign = "center";
        ctx.fillText(`${activeModule.label} representation failed and was disabled.`, W / 2, H / 2);
        markRepresentationFailed(activeModule.id);
        return false;
      }
      // Apply only validated draw-result state (M1-R03).
      if (Number.isFinite(result?.alpha)) {
        s.alpha = Math.min(1, Math.max(0, result.alpha));
      }
      if (result?.forceDiagnostics
        && typeof result.forceDiagnostics === "object") {
        s.forceDiagnostics = { ...result.forceDiagnostics };
      }
      ctx.restore();
      return Boolean(result?.keepAnimating) || Boolean(s.drag) || Boolean(s.pan);
    }
    const scheduler = createPreviewRafScheduler({ requestFrame: requestAnimationFrame, cancelFrame: cancelAnimationFrame, drawFrame: draw });
    schedulerRef.current = scheduler;
    requestDrawRef.current = scheduler.request;
    scheduler.request();
    return () => {
      scheduler.dispose();
      if (schedulerRef.current === scheduler) schedulerRef.current = null;
      if (requestDrawRef.current === scheduler.request) requestDrawRef.current = () => false;
    };
  }, [he, verts, topology, layout, viewMode,
    canvasSize, forceStrategy, effectiveRepresentation, exactOrder, vizLimit,
    instance, prepared, prepareInput, emphasis, encodings, services,
    activeModule, markRepresentationFailed, buildSimulationFrame,
    moduleTheme, moduleFailed, lineGraphUnavailable]);

  function toWorld(cx, cy) { const t = stateRef.current?.transform || { x: 0, y: 0, s: 1 }; return { wx: (cx - t.x) / t.s, wy: (cy - t.y) / t.s }; }
  function getXY(e) { const r = canvasRef.current.getBoundingClientRect(); const src = e.touches ? e.touches[0] : e; return { cx: src.clientX - r.left, cy: src.clientY - r.top }; }

  // Interaction semantics belong to the module; applying them (selection
  // state, hover, tooltip, pan/drag gestures) belongs to the host. A hit
  // descriptor with info === undefined leaves the tooltip untouched
  // (pointer-down), info === null clears it (hover miss).
  const runHitTest = useCallback((phase, cx, cy) => {
    const s = stateRef.current;
    if (!s || !instance || !prepared) return null;
    const { wx, wy } = toWorld(cx, cy);
    let intent;
    try {
      intent = instance.hitTest(Object.freeze({
        phase,
        x: wx,
        y: wy,
        zoomScale: s.transform.s,
        prepared,
        input: prepareInput,
        emphasis,
        encodings,
        services,
        simulation: buildSimulationFrame(s),
      }));
    } catch {
      markRepresentationFailed(activeModule?.id);
      clearTransientInteraction();
      return null;
    }
    // Validate the intent before applying any of it (M1-R03): only
    // displayed ids may be selected/hovered/dragged.
    return validateInteractionIntent(intent, {
      vertexIds: displayedVertexIds,
      hyperedgeIds: displayedHyperedgeIds,
      allowDrag: capabilities.nodeDragging,
    });
  }, [instance, prepared, prepareInput, emphasis, encodings, services,
    buildSimulationFrame, activeModule, capabilities,
    displayedVertexIds, displayedHyperedgeIds,
    markRepresentationFailed, clearTransientInteraction]);

  const onDown = useCallback(e => {
    e.preventDefault(); const s = stateRef.current; if (!s) return;
    const { cx, cy } = getXY(e);
    const hit = runHitTest("down", cx, cy);
    if (hit) {
      if (hit.dragVertexId != null) {
        s.drag = { id: hit.dragVertexId }; s.alpha = Math.max(s.alpha, 0.3);
      }
      if (hit.startPan) {
        s.pan = { cx, cy, tx: s.transform.x, ty: s.transform.y };
      }
      if (hit.selection?.type === "vertex") {
        setSelV(value => hit.selection.toggle && graphIdentifiersEqual(value, hit.selection.id)
          ? null : hit.selection.id);
        setSelHE(null);
      } else if (hit.selection?.type === "hyperedge") {
        setSelHE(value => hit.selection.toggle && graphIdentifiersEqual(value, hit.selection.id)
          ? null : hit.selection.id);
        setSelV(null);
      } else if (hit.clearSelection) {
        setSelV(null); setSelHE(null);
      }
      if (hit.hover) {
        setHoverV(previous => graphIdentifiersEqual(previous, hit.hover.vertexId)
          ? previous : hit.hover.vertexId ?? null);
        setHoverHE(previous => graphIdentifiersEqual(previous, hit.hover.hyperedgeId)
          ? previous : hit.hover.hyperedgeId ?? null);
        setHoverCell(hit.hover.cell ?? null);
      }
    }
    requestDrawRef.current();
  }, [runHitTest]);
  const onMove = useCallback(e => {
    e.preventDefault(); const s = stateRef.current; if (!s) return;
    const isMouseMove = !e.touches && typeof e.buttons === "number";
    if (isMouseMove && e.buttons === 0 && (s.drag || s.pan)) {
      s.drag = null;
      s.pan = null;
      requestDrawRef.current();
    }
    const { cx, cy } = getXY(e);
    if (s.drag) { const { wx, wy } = toWorld(cx, cy); const n = getGraphIdentifierValue(s.nodes, s.drag.id); if (n) { n.x = wx; n.y = wy; n.vx = 0; n.vy = 0; } requestDrawRef.current(); }
    else if (s.pan) { s.transform.x = s.pan.tx + (cx - s.pan.cx); s.transform.y = s.pan.ty + (cy - s.pan.cy); requestDrawRef.current(); }
    else {
      const hit = runHitTest("hover", cx, cy);
      if (hit) {
        setHoverV(previous => graphIdentifiersEqual(previous, hit.hover?.vertexId)
          ? previous : hit.hover?.vertexId ?? null);
        setHoverHE(previous => graphIdentifiersEqual(previous, hit.hover?.hyperedgeId)
          ? previous : hit.hover?.hyperedgeId ?? null);
        setHoverCell(hit.hover?.cell ?? null);
        if (hit.info !== undefined) {
          setInfo(hit.info ? { x: cx, y: cy, ...hit.info } : null);
        }
      }
    }
  }, [runHitTest]);
  const onUp = useCallback(() => { const s = stateRef.current; if (s && (s.drag || s.pan)) { s.drag = null; s.pan = null; requestDrawRef.current(); } }, []);
  const onWheel = useCallback(e => { e.preventDefault(); const s = stateRef.current; if (!s) return; const r = canvasRef.current.getBoundingClientRect(); const cx = Number.isFinite(e.clientX) ? e.clientX - r.left : r.width / 2, cy = Number.isFinite(e.clientY) ? e.clientY - r.top : r.height / 2; const ns2 = Math.min(8, Math.max(0.1, s.transform.s * Math.exp(-e.deltaY * 0.001))); s.transform.x = cx - (cx - s.transform.x) * (ns2 / s.transform.s); s.transform.y = cy - (cy - s.transform.y) * (ns2 / s.transform.s); s.transform.s = ns2; setZoom(Math.round(ns2 * 100)); setZoomScale(ns2); requestDrawRef.current(); }, []);
  useEffect(() => {
    window.addEventListener("mouseup", onUp);
    window.addEventListener("blur", onUp);
    return () => {
      window.removeEventListener("mouseup", onUp);
      window.removeEventListener("blur", onUp);
    };
  }, [onUp]);
  useEffect(() => { const c = canvasRef.current; if (!c) return; c.addEventListener("wheel", onWheel, { passive: false }); return () => c.removeEventListener("wheel", onWheel); }, [onWheel]);
  const reset = useCallback(() => { const s = stateRef.current; if (s) { s.transform = { x: 0, y: 0, s: 1 }; s.drag = null; s.pan = null; if (layout === "force" && capabilities.forceLayout) s.alpha = 0.8; } setZoom(100); setZoomScale(1); setSelHE(null); setSelV(null); setHoverHE(null); setHoverV(null); setHoverCell(null); setInfo(null); setSearchValue(""); setHyperedgeSearch(""); setCustomLimitError(""); requestDrawRef.current(); }, [layout, setSearchValue, capabilities]);
  const reheat = useCallback(() => {
    if (layout !== "force" || !capabilities.forceLayout) return;
    if (reheatForceState(stateRef.current)) requestDrawRef.current();
  }, [layout, capabilities]);
  function downloadPNG() { const c = canvasRef.current; if (!c) return; const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = "hypergraph.png"; a.click(); }
  useEffect(() => {
    if (resetSignal === lastResetSignalRef.current) return;
    lastResetSignalRef.current = resetSignal;
    reset();
  }, [resetSignal, reset]);
  useEffect(() => {
    if (reheatSignal === lastReheatSignalRef.current) return;
    lastReheatSignalRef.current = reheatSignal;
    reheat();
  }, [reheatSignal, reheat]);
  useEffect(() => {
    if (exportPngSignal === lastExportPngSignalRef.current) return;
    lastExportPngSignalRef.current = exportPngSignal;
    downloadPNG();
  }, [exportPngSignal]);

  function applyCustomPreviewLimit(event) {
    event.preventDefault();
    const parsed = parsePreviewLimitInput(customLimit);
    if (!parsed.ok) {
      setCustomLimitError(parsed.error);
      return;
    }
    setVizLimit(parsed.value);
    setCustomLimit(String(parsed.value));
    setCustomLimitError("");
  }
  const selInfo = useMemo(() => {
    if (selHE != null) {
      const h = he.find(x => graphIdentifiersEqual(x.id, selHE)); if (!h) return null;
      const attrs = hyperedgeMetadata(h);
      const partial = partialFor(h);
      if (partial.partial) attrs.push(["displayed membership", `partially displayed: ${partial.displayed} of ${partial.total} members`]);
      return { type: "hyperedge", id: h.id, attrs };
    }
    if (selV != null) {
      const inHEs = he.filter(h => h.vertices.map(String).includes(String(selV)));
      const attrs = degreeEncodingsAvailable
        ? [["degree (complete graph)", String(degreeMap.get(String(selV)) ?? 0)]]
        : [];
      attrs.push([degreeEncodingsAvailable ? "in (displayed)" : "in (displayed update preview)", inHEs.map(h => h.id).join(", ") || "none"]);
      return { type: "vertex", id: String(selV), attrs };
    }
    return null;
  }, [selHE, selV, he, degreeMap, partialFor, degreeEncodingsAvailable]);

  useEffect(() => {
    onSelectionChange?.(selInfo ? { type: selInfo.type, id: String(selInfo.id) } : null);
  }, [onSelectionChange, selInfo]);

  const btnBase = (active, color = T.teal) => ({ padding: "4px 10px", borderRadius: 4, fontSize: 12, fontWeight: active ? 600 : 400, border: "1px solid " + (active ? color : T.borderStrong), background: active ? color + "14" : T.surface, color: active ? color : T.textDim, cursor: "pointer" });
  const forceLayoutModule = representationRegistry.list()
    .find(moduleDescriptor => negotiateCapabilities(moduleDescriptor).forceLayout);
  const activeControls = activeModule?.controls ?? [];
  const inactiveControlNotes = representationRegistry.controls()
    .filter(control => control.inactiveNote
      && !activeControls.some(active => active.id === control.id));

  return (
    <div>
      {!previewData.complete && <div role="status" style={{ marginBottom: 10, color: T.textDim }}>
        Bounded display: {previewData.renderedHyperedges.toLocaleString()} of {previewData.totalHyperedges.toLocaleString()} hyperedges;
        {" "}{previewData.renderedVertices.toLocaleString()}{totalVertexCount == null ? " displayed vertices" : ` of ${totalVertexCount.toLocaleString()} vertices`};
        {" "}{previewData.renderedIncidences.toLocaleString()} of {previewData.totalIncidences.toLocaleString()} memberships.
        {" "}Canvas budgets: 200 hyperedges, 1,000 vertices, 3,000 memberships. {previewData.selectionPolicy}
        {" "}Statistics and exports use the complete graph. Line Graph computes the exact requested hyperedge prefix; the canvas remains bounded.
      </div>}
      {failedRepresentations.length > 0 && <div role="alert" style={{ marginBottom: 10, color: T.rose, fontSize: 12 }}>
        {failedRepresentations.map(id => representationRegistry.get(id)?.label ?? id).join(", ")}
        {" "}representation failed and has been disabled for this session
        {activeModule ? `; showing ${activeModule.label} instead.`
          : lineGraphUnavailable
            ? "; no compatible Line Graph representation is available."
            : "."}
      </div>}
      {lineGraphUnavailable && <div role="alert" style={{ marginBottom: 10, color: T.rose, fontSize: 12 }}>
        Line Graph representation unavailable: no compatible renderer is
        registered. Switch to Hypergraph view to inspect the graph.
      </div>}
      {!activeModule && !lineGraphUnavailable && <div role="alert" style={{ marginBottom: 10, color: T.rose, fontSize: 12 }}>
        No visualization representation is available.
      </div>}
      {/* Toolbar row 1 */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: T.text, fontFamily: T.fontSerif }}>Graph Preview</span>
        </div>
        {/* View mode */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 13, color: T.textDim }}>view</span>
          {[["hypergraph", "Hypergraph"], ["linegraph", "Line Graph"]].map(([id, label]) => (
            <button key={id} onClick={() => setViewModeValue(id)} style={btnBase(viewMode === id, T.accent)}>{label}</button>
          ))}
        </div>
        {/* Layout (capability-gated: only spatial representations use it) */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 13, color: T.textDim }}>layout</span>
          {[["force", "Force"], ["circular", "Circular"], ["grid", "Grid"]].map(([id, label]) => (
            <button key={id} disabled={!capabilities.forceLayout} title={!capabilities.forceLayout && forceLayoutModule ? `Layout applies to the ${forceLayoutModule.label} representation` : undefined} onClick={() => setLayoutValue(id)} style={{ ...btnBase(layout === id, T.accent), opacity: !capabilities.forceLayout ? 0.45 : 1, cursor: !capabilities.forceLayout ? "not-allowed" : "pointer" }}>{label}</button>
          ))}
        </div>
        {/* Show N */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 13, color: T.textDim }}>show</span>
          {[10, 25, 50, 100, 200].map(n => (
            <button key={n} onClick={() => { setVizLimit(n); setCustomLimitError(""); }} style={{ padding: "4px 11px", borderRadius: 4, fontSize: 13, fontWeight: vizLimit === n ? 700 : 400, border: "1px solid " + (vizLimit === n ? T.accent : T.border), background: vizLimit === n ? T.accentLt : "transparent", color: vizLimit === n ? T.accent : T.textDim, cursor: "pointer" }}>{n}</button>
          ))}
          <form aria-label="Custom preview size" onSubmit={applyCustomPreviewLimit} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <label htmlFor="custom-preview-size" style={{ fontSize: 12, color: T.textDim }}>Custom:</label>
            <input id="custom-preview-size" aria-label="Custom preview size value" inputMode="numeric" value={customLimit} onChange={event => setCustomLimit(event.target.value)} placeholder={`${PREVIEW_LIMIT_MIN}-${PREVIEW_LIMIT_MAX}`} maxLength={12} style={{ width: 78, padding: "4px 7px", borderRadius: 4, border: "1px solid " + (customLimitError ? T.rose : T.border), fontSize: 12, fontFamily: "monospace", background: T.surface, color: T.text }} />
            <button type="submit" style={{ padding: "4px 9px", borderRadius: 4, border: "1px solid " + T.accent, background: T.accentLt, color: T.accent, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Apply</button>
          </form>
          <span style={{ fontSize: 13, color: T.textFaint }}>of {hyperedges.length}</span>
        </div>
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: T.textFaint, fontFamily: "monospace" }}>{zoom}%</span>
          <button onClick={reset} style={{ padding: "5px 12px", borderRadius: 4, border: "1px solid " + T.border, background: "transparent", color: T.textDim, fontSize: 13, cursor: "pointer" }}>reset</button>
          <button onClick={reheat} disabled={layout !== "force" || !capabilities.forceLayout} title={!capabilities.forceLayout && forceLayoutModule ? `Reheat applies to the ${forceLayoutModule.label} force layout only` : layout === "force" ? `Restart ${forceStrategy.forceMode} Force simulation` : "Reheat is available only for Force layout"} style={{ padding: "5px 12px", borderRadius: 4, border: "1px solid " + T.border, background: "transparent", color: layout === "force" && capabilities.forceLayout ? T.textDim : T.textFaint, fontSize: 13, cursor: layout === "force" && capabilities.forceLayout ? "pointer" : "not-allowed" }}>reheat</button>
          <button onClick={downloadPNG} style={{ padding: "5px 12px", borderRadius: 4, border: "1px solid " + T.border, background: "transparent", color: T.accent, fontSize: 13, cursor: "pointer", fontWeight: 600 }}>↓ PNG</button>
        </div>
      </div>
      {customLimitError && <div role="alert" style={{ marginBottom: 8, color: T.rose, fontSize: 12 }}>{customLimitError}</div>}
      {/* Search */}
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
        <input aria-label="Search vertex" maxLength={PREVIEW_SEARCH_MAX_LENGTH} value={search} onChange={e => setSearchValue(e.target.value)} placeholder="Search vertex…" style={{ padding: "7px 14px", borderRadius: 4, border: "1px solid " + (searchHit != null ? T.accent : T.border), fontSize: 13, fontFamily: "monospace", outline: "none", width: 220, background: searchHit != null ? T.accentLt : T.surface, color: T.text }} />
        {search && <button aria-label="Clear vertex search" onClick={() => setSearchValue("")} style={{ fontSize: 12, color: T.textDim, background: "none", border: "none", cursor: "pointer" }}>✕</button>}
        {searchHit != null && <span style={{ fontSize: 12, color: T.accent, fontWeight: 600 }}>Found: {String(searchHit)}</span>}
        {search && searchHit == null && <span role="status" style={{ fontSize: 12, color: T.rose }}>Vertex not found</span>}
        {viewMode === "hypergraph" ? <>
          <input aria-label="Search hyperedge" maxLength={PREVIEW_SEARCH_MAX_LENGTH} value={hyperedgeSearch} onChange={event => setHyperedgeSearch(event.target.value)} placeholder="Search hyperedge…" style={{ padding: "7px 14px", borderRadius: 4, border: "1px solid " + (hyperedgeSearchHits.length ? T.teal : T.border), fontSize: 13, fontFamily: "monospace", outline: "none", width: 220, background: hyperedgeSearchHits.length ? T.tealLt : T.surface, color: T.text }} />
          {hyperedgeSearch && <button aria-label="Clear hyperedge search" onClick={() => setHyperedgeSearch("")} style={{ fontSize: 12, color: T.textDim, background: "none", border: "none", cursor: "pointer" }}>✕</button>}
          {hyperedgeSearch && (hyperedgeSearchHits.length
            ? <span role="status" style={{ fontSize: 12, color: T.teal, fontWeight: 600 }}>Found {hyperedgeSearchHits.length}: {hyperedgeSearchHits.slice(0, 3).map(item => String(item.id)).join(", ")}{hyperedgeSearchHits.length > 3 ? "…" : ""}</span>
            : <span role="status" style={{ fontSize: 12, color: T.rose }}>Hyperedge not found</span>)}
        </> : <span style={{ fontSize: 12, color: T.textFaint }}>Hyperedge search is available in Hypergraph view; Line Graph dots are vertices.</span>}
        <span style={{ fontSize: 12, color: T.textFaint, marginLeft: "auto" }}>{moduleHint}</span>
      </div>
      {/* Representation selector (registry-driven) + encoding controls */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 10, flexWrap: "wrap", fontSize: 13, color: T.textDim }}>
        {viewMode === "hypergraph" && representationRegistry.list().length > 0 && (
          <fieldset style={{ display: "flex", alignItems: "center", gap: 10, border: 0, padding: 0, margin: 0 }}>
            <legend style={{ float: "left", marginRight: 2 }}>representation</legend>
            {representationRegistry.list().map(moduleDescriptor => {
              const failed = failedRepresentations.includes(moduleDescriptor.id);
              return (
              <label key={moduleDescriptor.id} title={failed ? `${moduleDescriptor.label} failed and is disabled for this session` : undefined} style={{ display: "flex", alignItems: "center", gap: 4, color: failed ? T.textFaint : undefined }}>
                <input type="radio" name="viz-representation" value={moduleDescriptor.id} checked={effectiveRepresentation === moduleDescriptor.id} disabled={failed} onChange={() => { setRepresentation(moduleDescriptor.id); clearTransientInteraction(); }} />
                {moduleDescriptor.label}{failed ? " (failed)" : ""}
              </label>
              );
            })}
          </fieldset>
        )}
        {viewMode === "hypergraph" && activeControls.filter(control => control.placement !== "after-encodings").map(control => control.kind === "select" ? (
          <label key={control.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {control.label}
            <select aria-label={control.ariaLabel ?? control.label} value={moduleOptions[control.id] ?? control.defaultValue} onChange={event => { setModuleOptions(previous => ({ ...previous, [control.id]: event.target.value })); if (control.invalidatesInteraction) clearTransientInteraction(); }} style={{ font: "inherit", padding: "2px 4px" }}>
              {control.options.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ) : (
          <label key={control.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <input type="checkbox" checked={Boolean(moduleOptions[control.id] ?? control.defaultValue)} onChange={event => { setModuleOptions(previous => ({ ...previous, [control.id]: event.target.checked })); if (control.invalidatesInteraction) clearTransientInteraction(); }} />
            {control.label}
          </label>
        ))}
        <fieldset style={{ display: "flex", alignItems: "center", gap: 10, border: 0, padding: 0, margin: 0 }}>
          <legend style={{ float: "left", marginRight: 2 }}>color</legend>
          {[["identity", "Hyperedge identity"], ["component", "Algorithm result"], ["degree", "Vertex degree"]].map(([id, label]) => {
            const encodingUnsupported = !capabilities.vertexColorEncodings && id !== "identity";
            const disabled = encodingUnsupported
              || (id === "component" && !algorithmResultAvailable)
              || (id === "degree" && !degreeEncodingsAvailable);
            const title = encodingUnsupported
              ? activeModule?.colorEncodingDisabledTitle
                ?? `${activeModule?.label ?? "This representation"} does not show vertex color encodings.`
              : id === "component" && disabled
                ? "Run Connected Components or K-Core first; colors come from the latest such result."
                : id === "degree" && disabled
                  ? "Degree encodings are unavailable during update preview (mixed proposed/deleted graph)."
                  : undefined;
            return (
              <label key={id} title={title} style={{ display: "flex", alignItems: "center", gap: 4, color: disabled ? T.textFaint : T.textDim }}>
                <input type="radio" name="viz-color-mode" value={id} checked={representationColorMode === id} disabled={disabled} onChange={() => setColorMode(id)} />
                {label}
              </label>
            );
          })}
        </fieldset>
        {!algorithmResultAvailable && capabilities.vertexColorEncodings && <span style={{ fontSize: 12, color: T.textFaint }}>Algorithm result color needs a Connected Components or K-Core result.</span>}
        {!capabilities.vertexColorEncodings && activeModule?.encodingNote && <span style={{ fontSize: 12, color: T.textFaint }}>{activeModule.encodingNote}</span>}
        <label title={!capabilities.vertexSizeEncoding ? activeModule?.sizeEncodingDisabledTitle ?? `${activeModule?.label ?? "This representation"} does not show vertex size encoding.` : degreeEncodingsAvailable ? undefined : "Degree encodings are unavailable during update preview (mixed proposed/deleted graph)."} style={{ display: "flex", alignItems: "center", gap: 4, color: degreeEncodingsAvailable && capabilities.vertexSizeEncoding ? T.textDim : T.textFaint }}>
          <input type="checkbox" checked={representationSizeByDegree} disabled={!degreeEncodingsAvailable || !capabilities.vertexSizeEncoding} onChange={event => setSizeByDegree(event.target.checked)} />
          Size by degree
        </label>
        {!degreeEncodingsAvailable && <span style={{ fontSize: 12, color: T.textFaint }}>Degree encodings are unavailable during update preview (mixed proposed/deleted graph).</span>}
        {viewMode === "hypergraph" && activeControls.filter(control => control.placement === "after-encodings").map(control => (
          <label key={control.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <input type="checkbox" checked={Boolean(moduleOptions[control.id] ?? control.defaultValue)} onChange={event => { setModuleOptions(previous => ({ ...previous, [control.id]: event.target.checked })); if (control.invalidatesInteraction) clearTransientInteraction(); }} />
            {control.label}
          </label>
        ))}
        {viewMode === "hypergraph" && inactiveControlNotes.map(control => (
          <span key={control.id} style={{ fontSize: 12, color: T.textFaint }}>
            {control.inactiveNote}{moduleOptions[control.id] ? control.inactiveNoteActiveSuffix ?? "" : ""}
          </span>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 260px", gap: 12 }}>
        <div ref={containerRef} style={{ position: "relative", minWidth: 0, minHeight: 520, borderRadius: 6, overflow: "hidden", border: "1px solid " + T.border, background: "#FFFFFF", boxShadow: T.shadowSm }}>
          <canvas ref={canvasRef} onMouseDown={onDown} onMouseMove={onMove} onMouseUp={onUp} onMouseLeave={() => { onUp(); clearTransientInteraction(); }} onTouchStart={onDown} onTouchMove={onMove} onTouchEnd={onUp} onTouchCancel={onUp} style={{ width: "100%", height: canvasSize.height, display: "block", cursor: "crosshair" }} />
          {info && (<div style={{ position: "absolute", left: Math.min(info.x + 16, 400), top: Math.max(0, info.y - 12), background: "rgba(255,255,255,0.97)", border: "1px solid " + T.border, borderRadius: 6, padding: "10px 16px", pointerEvents: "none", fontSize: 13, fontFamily: "monospace", color: T.text, zIndex: 10, boxShadow: T.shadowSm, whiteSpace: "nowrap" }}><div style={{ fontWeight: 700, color: T.accent, marginBottom: 5 }}>{info.title}</div>{info.lines.map((l, i) => <div key={i} style={{ color: T.textDim, lineHeight: 1.8 }}>{l}</div>)}</div>)}
          {viewMode === "linegraph" && v2vProjection.status === DERIVED_STATUS.OVER_BUDGET && (
            <div style={{ position: "absolute", left: 16, top: 16, right: 16, background: "rgba(255,255,255,0.96)", border: "1px solid " + T.amber + "66", borderRadius: 6, padding: "10px 14px", fontSize: 13, color: T.textDim, boxShadow: T.shadowSm }}>
              <strong style={{ color: T.amber }}>Line Graph not computed.</strong> {v2vProjection.reason}
            </div>
          )}
          {viewMode === "linegraph" && v2vProjection.status === DERIVED_STATUS.COMPUTING && (
            <div role="status" style={{ position: "absolute", left: 16, top: 16, right: 16, background: "rgba(255,255,255,0.96)", border: "1px solid " + T.accent + "66", borderRadius: 6, padding: "10px 14px", fontSize: 13, color: T.textDim, boxShadow: T.shadowSm }}>
              <strong style={{ color: T.accent }}>Computing exact Line Graph…</strong> You can switch back to Hypergraph to cancel this request.
            </div>
          )}
          {viewMode === "linegraph" && [DERIVED_STATUS.ERROR, DERIVED_STATUS.CANCELLED].includes(v2vProjection.status) && (
            <div role="alert" style={{ position: "absolute", left: 16, top: 16, right: 16, background: "rgba(255,255,255,0.96)", border: "1px solid " + T.rose + "66", borderRadius: 6, padding: "10px 14px", fontSize: 13, color: T.textDim }}>
              <strong style={{ color: T.rose }}>Line Graph unavailable.</strong> {v2vProjection.reason}
            </div>
          )}
          {viewMode === "linegraph" && v2vProjection.status === DERIVED_STATUS.COMPUTED && !lineGraphVisual.complete && (
            <div role="status" style={{ position: "absolute", left: 16, top: 16, right: 16, background: "rgba(255,255,255,0.96)", border: "1px solid " + T.amber + "66", borderRadius: 6, padding: "10px 14px", fontSize: 13, color: T.textDim }}>
              <strong style={{ color: T.amber }}>Line Graph computed exactly.</strong> Previewing {lineGraphVisual.renderedEdgeCount.toLocaleString()} of {lineGraphVisual.analyticalEdgeCount.toLocaleString()} edges using deterministic LOD; exports remain exact.
            </div>
          )}
          {viewMode === "hypergraph" && capabilities.coMembershipOverlay && showCoMembership && !coMembershipVisual.complete && (
            <div role="status" style={{ position: "absolute", left: 16, top: 16, right: 16, background: "rgba(255,255,255,0.94)", border: "1px solid " + T.border, borderRadius: 6, padding: "8px 12px", fontSize: 12, color: T.textDim }}>
              Previewing {coMembershipVisual.usage.renderedVisualRelations.toLocaleString()} of {coMembershipVisual.usage.totalCandidateRelations.toLocaleString()} candidate co-membership links. This deterministic visual sample is not the analytical Line Graph.
            </div>
          )}
          {layout === "force" && capabilities.forceLayout && (
            <div style={{ position: "absolute", left: 16, bottom: 12, background: "rgba(255,255,255,0.96)", border: "1px solid " + T.border, borderRadius: 6, padding: "8px 12px", fontSize: 12, color: T.textDim }}>
              Force: {forceStrategy.forceMode} repulsion · incidence-centroid topology
            </div>
          )}
          <div style={{ position: "absolute", bottom: 12, right: 16, fontSize: 11, color: T.textFaint, fontFamily: "monospace", userSelect: "none" }}>
            {moduleCornerLabel}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ background: T.surface, border: "1px solid " + T.border, borderRadius: 6, padding: 16, boxShadow: T.shadowSm, minHeight: 100 }}>
            {selInfo ? (<><div style={{ fontSize: 11, color: T.textFaint, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8, fontWeight: 600 }}>Selected</div><div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 17, color: selInfo.type === "hyperedge" ? T.accent : T.teal, marginBottom: 10 }}>{selInfo.id}</div>{selInfo.attrs.map(([k, v]) => (<div key={k} style={{ marginBottom: 9 }}><div style={{ fontSize: 11, color: T.textFaint, textTransform: "uppercase", letterSpacing: .7, marginBottom: 2, fontWeight: 600 }}>{k}</div><div style={{ fontSize: 13, color: T.text, fontFamily: "monospace", wordBreak: "break-all", lineHeight: 1.6 }}>{v}</div></div>))}<button onClick={() => { setSelHE(null); setSelV(null); }} style={{ marginTop: 4, fontSize: 12, color: T.textDim, background: "none", border: "1px solid " + T.border, borderRadius: 4, padding: "4px 12px", cursor: "pointer" }}>clear ×</button></>) : (<div style={{ color: T.textFaint, fontSize: 13, textAlign: "center", padding: "20px 0", lineHeight: 1.8, whiteSpace: "pre-line" }}>{moduleEmptySelectionHint}</div>)}
          </div>
          <div style={{ background: T.surface, border: "1px solid " + T.border, borderRadius: 6, padding: 10, flex: 1, overflowY: "auto", maxHeight: 380, boxShadow: T.shadowSm }}>
            <div style={{ fontSize: 11, color: T.textFaint, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8, fontWeight: 600, padding: "0 4px" }}>Hyperedges ({filteredHyperedgeList.length}{hyperedgeSearch.trim() ? ` of ${he.length}` : ""})</div>
            {filteredHyperedgeList.map(h => { const i = edgeOrdinals.get(h); const selected = graphIdentifiersEqual(selHE, h.id); const semantic = updateSemantics?.get(h.id); const swatch = UPDATE_PREVIEW_COLORS[semantic] ?? identityColors[i]; return (<div key={h.id} onClick={() => { setSelHE(value => graphIdentifiersEqual(value, h.id) ? null : h.id); setSelV(null); }} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", borderRadius: 4, cursor: "pointer", marginBottom: 3, background: selected ? T.accentLt : "transparent", border: "1px solid " + (selected ? T.accent + "55" : "transparent"), transition: "all .12s" }}><div style={{ width: 10, height: 10, borderRadius: 3, flexShrink: 0, background: swatch }} /><span style={{ fontFamily: "monospace", fontSize: 13, fontWeight: 700, color: selected ? T.accent : T.text }}>{h.id}</span>{semantic && <span style={{ fontSize: 10, color: T.textDim }}>[{semantic}]</span>}{h.time != null && <span style={{ fontSize: 10, color: T.teal }}>t{h.time}</span>}{shouldDisplayWeight(h.weight) && <span style={{ fontSize: 10, color: T.amber }}>w{h.weight}</span>}<span style={{ fontSize: 12, color: T.textDim, marginLeft: "auto", fontFamily: "monospace" }}>{h.vertices.length}v</span></div>); })}
            {hyperedgeSearch.trim() && filteredHyperedgeList.length === 0 && <div style={{ padding: "12px 8px", fontSize: 12, color: T.textFaint }}>No hyperedges match this read-only filter.</div>}
          </div>
        </div>
      </div>
      {/* Legend: module items first, then host common encoding legend
          gated by negotiated capabilities and module suppression flags. */}
      <div aria-label="Visualization legend" style={{ marginTop: 10, fontSize: 12, color: T.textDim, display: "flex", flexWrap: "wrap", gap: "4px 14px", alignItems: "center" }}>
        <strong style={{ color: T.text }}>Legend</strong>
        {moduleLegend.items.map((item, index) => item.kind === "swatch" ? (
          <span key={index} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: item.color, display: "inline-block" }} />
            {item.text}
          </span>
        ) : <span key={index}>{item.text}</span>)}
        {viewMode === "hypergraph" && representationColorMode === "identity" && !moduleLegend.suppressIdentityLegend && <>
          {identityLegend.entries.map(entry => (
            <span key={String(entry.id)} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: entry.color, display: "inline-block" }} />
              {String(entry.id)}{entry.semantic ? ` [${entry.semantic}]` : ""}
            </span>
          ))}
          {identityLegend.additionalCount > 0 && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: identityLegend.uncolored, display: "inline-block" }} />
              additional hyperedges (uncolored{presentSemantics.length ? ", except update-state colors" : ""}): {identityLegend.additionalCount}
            </span>
          )}
        </>}
        {representationColorMode === "component" && componentLegendColors.map((color, index) => (
          <span key={color} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: color, display: "inline-block" }} />
            displayed result color {index + 1} of {componentLegendColors.length} distinct
          </span>
        ))}
        {representationColorMode === "degree" && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            vertex degree in complete graph (log scale): {minDegree}
            <span aria-hidden="true" style={{ width: 14, height: 10, borderRadius: 3, background: degreeColor(minDegree, minDegree, maxDegree), display: "inline-block" }} />
            →
            <span aria-hidden="true" style={{ width: 14, height: 10, borderRadius: 3, background: degreeColor(maxDegree, minDegree, maxDegree), display: "inline-block" }} />
            {maxDegree}
          </span>
        )}
        {representationSizeByDegree && <span>dot size ∝ √degree (complete graph)</span>}
        {!moduleLegend.suppressSemanticLegend && presentSemantics.map(semantic => (
          <span key={semantic} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: UPDATE_PREVIEW_COLORS[semantic], display: "inline-block" }} />
            {semantic}
          </span>
        ))}
      </div>
      <p style={{ marginTop: 4, fontSize: 12, color: T.textFaint }}>
        {moduleCaption}
        {viewMode === "hypergraph" && !previewData.complete && " Bounded display: some hyperedges may be partially displayed; selecting or hovering one reports displayed vs total members."}
        {moduleCaptionNotes.map(note => ` ${note}`).join("")}
        {representationColorMode === "degree" && " Vertex color is degree in the complete graph on a log scale."}
        {representationColorMode === "component" && " Vertex color comes from the latest Connected Components or K-Core result."}
      </p>
      {updateSemantics && <div role="status" style={{ marginTop: 10 }}>
        {moduleUpdateNotice}
        {hyperedges.length > he.length && ` Sampled view: ${he.length} of ${hyperedges.length} edges under the existing preview limit.`}
        {viewMode !== "hypergraph" && " Switch to Hypergraph view to inspect edge changes."}
      </div>}
      {sortedVertices.length > 100 && <div aria-label="Preview vertex pages"><button disabled={safeVertexPage === 0} onClick={() => setVertexPage(safeVertexPage - 1)}>Previous vertices</button> Page {safeVertexPage + 1} of {Math.ceil(sortedVertices.length / 100)} <button disabled={(safeVertexPage + 1) * 100 >= sortedVertices.length} onClick={() => setVertexPage(safeVertexPage + 1)}>Next vertices</button></div>}
      <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
        {sortedVertices.slice(safeVertexPage * 100, (safeVertexPage + 1) * 100).map(v => { const active = graphIdentifiersEqual(selV, v) || (selHE != null && selectedMembers.has(String(v))) || graphIdentifiersEqual(searchHit, v); return (<div key={String(v)} onClick={() => { setSelV(x => graphIdentifiersEqual(x, v) ? null : v); setSelHE(null); }} style={{ padding: "4px 12px", borderRadius: 6, cursor: "pointer", border: "1px solid " + (active ? T.accent : T.border), background: active ? T.accentLt : "transparent", fontSize: 13, fontFamily: "monospace", color: active ? T.accent : T.textDim, transition: "all .12s", fontWeight: active ? 700 : 400 }}>{String(v)}</div>); })}
      </div>
    </div>
  );
}
