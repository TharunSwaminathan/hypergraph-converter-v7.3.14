// Viz M1 representation contract (version 1).
//
// A representation module is TRUSTED, in-tree code registered statically in
// registry.js. There is deliberately no marketplace, remote loading,
// dynamic import, eval, or any other plugin execution path: adding a
// representation means adding a reviewed source file and one registry
// entry. See docs/CANDY_VIZ_MODULE_ARCHITECTURE.md for the full contract.
//
// Authority isolation: modules receive only the bounded, read-only preview
// projection the host prepared (displayed hyperedges/vertices, encodings,
// emphasis, theme, and narrow host services). They must not import graph
// authority, persistence, backend, algorithm, or chatbot code, must not
// mutate their inputs, and cannot commit graph changes: interaction is
// reported back to the host as intent descriptors (see hitTest below) and
// the host alone owns selection state and onSelectionChange reporting.

export const REPRESENTATION_CONTRACT_VERSION = 1;
export const SUPPORTED_CONTRACT_VERSIONS = Object.freeze([1]);

/**
 * Capability keys a module may declare. Every key is boolean; omitted keys
 * default to false. Unknown keys are rejected so a typo cannot silently
 * disable (or claim) a capability. The host negotiates the effective set
 * as declared ∩ host-supported and drives common controls, legend, and
 * encoding availability from the result — the host contains no
 * per-representation conditionals.
 */
export const CAPABILITY_KEYS = Object.freeze([
  // Draws exact displayed incidence (bipartite lines / matrix cells).
  "exactIncidence",
  // Offers the shared ordering control (source / displayed degree / name).
  "ordering",
  // Renders vertex color encodings (algorithm result / vertex degree).
  "vertexColorEncodings",
  // Renders the vertex size-by-degree encoding.
  "vertexSizeEncoding",
  // Can overlay derived co-membership projection lines.
  "coMembershipOverlay",
  // Uses the host spatial layout (force/circular/grid) and reheat.
  "forceLayout",
  // Vertices can be dragged to new positions.
  "nodeDragging",
  // Draws algorithm traversal highlight (visited/frontier/edges used).
  "traversalHighlight",
  // Hyperedge marks carry update-preview semantic colors.
  "updatePreviewSemanticColors",
  // Can render the legacy Line Graph view (derived co-membership edges +
  // vertex dots, no incidence marks). Only modules declaring this are
  // eligible for Line Graph resolution; the ordinary default flag does
  // not confer Line Graph compatibility (M1-R02).
  "legacyLineGraph",
]);

export const HOST_CAPABILITIES = Object.freeze(Object.fromEntries(
  CAPABILITY_KEYS.map(key => [key, true]),
));

const CONTROL_KINDS = Object.freeze(["select", "checkbox"]);

// Required instance methods. Optional methods (legend, caption,
// captionNotes, hint, cornerLabel, emptySelectionHint,
// updatePreviewNotice, invalidate) are type-checked when present.
const REQUIRED_INSTANCE_METHODS = Object.freeze(["prepare", "draw", "hitTest", "dispose"]);
const OPTIONAL_INSTANCE_METHODS = Object.freeze([
  "legend", "caption", "captionNotes", "hint", "cornerLabel",
  "emptySelectionHint", "updatePreviewNotice", "invalidate",
]);

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate a representation module descriptor:
 * {
 *   id: string (kebab-case, unique in the registry),
 *   label: string (selector label),
 *   contractVersion: 1,
 *   order: finite number (deterministic selector ordering; ties by id),
 *   default?: boolean (at most one available default wins),
 *   available?: boolean (false = registered but not offered),
 *   unavailableReason?: string,
 *   capabilities: { [CAPABILITY_KEYS]: boolean },
 *   controls?: [{ id, kind: "select"|"checkbox", label, ariaLabel?,
 *                 options?: [{value,label}] (select), defaultValue,
 *                 placement?, invalidatesInteraction?,
 *                 inactiveNote?, inactiveNoteActiveSuffix? }],
 *   encodingNote?: string (shown when vertex encodings are not rendered),
 *   colorEncodingDisabledTitle?: string,
 *   sizeEncodingDisabledTitle?: string,
 *   create: () => instance
 * }
 * Returns { ok, errors: string[] }; never throws.
 */
export function validateRepresentationModule(candidate) {
  const errors = [];
  if (!isPlainObject(candidate)) {
    return { ok: false, errors: ["module descriptor must be an object"] };
  }
  if (typeof candidate.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(candidate.id)) {
    errors.push("id must be a kebab-case string starting with a letter");
  }
  if (typeof candidate.label !== "string" || candidate.label.trim() === "") {
    errors.push("label must be a non-empty string");
  }
  if (!SUPPORTED_CONTRACT_VERSIONS.includes(candidate.contractVersion)) {
    errors.push(`contractVersion must be one of ${SUPPORTED_CONTRACT_VERSIONS.join(", ")}`);
  }
  if (!Number.isFinite(candidate.order)) {
    errors.push("order must be a finite number");
  }
  for (const flag of ["default", "available"]) {
    if (candidate[flag] !== undefined && typeof candidate[flag] !== "boolean") {
      errors.push(`${flag} must be a boolean when present`);
    }
  }
  if (candidate.unavailableReason !== undefined
    && typeof candidate.unavailableReason !== "string") {
    errors.push("unavailableReason must be a string when present");
  }
  if (!isPlainObject(candidate.capabilities)) {
    errors.push("capabilities must be an object");
  } else {
    for (const [key, value] of Object.entries(candidate.capabilities)) {
      if (!CAPABILITY_KEYS.includes(key)) {
        errors.push(`unknown capability "${key}"`);
      } else if (typeof value !== "boolean") {
        errors.push(`capability "${key}" must be a boolean`);
      }
    }
  }
  if (candidate.controls !== undefined) {
    if (!Array.isArray(candidate.controls)) {
      errors.push("controls must be an array when present");
    } else {
      const seenControlIds = new Set();
      for (const control of candidate.controls) {
        if (!isPlainObject(control)) {
          errors.push("each control must be an object");
          continue;
        }
        if (typeof control.id !== "string" || control.id === "") {
          errors.push("control id must be a non-empty string");
        } else if (seenControlIds.has(control.id)) {
          errors.push(`duplicate control id "${control.id}"`);
        } else {
          seenControlIds.add(control.id);
        }
        if (!CONTROL_KINDS.includes(control.kind)) {
          errors.push(`control "${control.id}" kind must be one of ${CONTROL_KINDS.join(", ")}`);
        }
        if (typeof control.label !== "string" || control.label === "") {
          errors.push(`control "${control.id}" label must be a non-empty string`);
        }
        if (control.kind === "select") {
          if (!Array.isArray(control.options) || control.options.length === 0
            || control.options.some(option => !isPlainObject(option)
              || typeof option.value !== "string" || typeof option.label !== "string")) {
            errors.push(`select control "${control.id}" needs options [{value,label}]`);
          } else if (!control.options.some(option => option.value === control.defaultValue)) {
            errors.push(`select control "${control.id}" defaultValue must be one of its options`);
          }
        }
        if (control.kind === "checkbox" && typeof control.defaultValue !== "boolean") {
          errors.push(`checkbox control "${control.id}" defaultValue must be a boolean`);
        }
      }
    }
  }
  for (const note of ["encodingNote", "colorEncodingDisabledTitle", "sizeEncodingDisabledTitle"]) {
    if (candidate[note] !== undefined && typeof candidate[note] !== "string") {
      errors.push(`${note} must be a string when present`);
    }
  }
  if (typeof candidate.create !== "function") {
    errors.push("create must be a function returning an instance");
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Validate an instance returned by module.create():
 * {
 *   prepare(input) -> prepared object (may carry `flags`),
 *   draw(frame) -> { keepAnimating?: boolean } | undefined,
 *   hitTest(hitInput) -> hit descriptor | null,
 *   dispose() (idempotent),
 *   legend?(context) -> { items, suppressIdentityLegend?,
 *                         suppressSemanticLegend? },
 *   caption?(context) -> string, captionNotes?(context) -> string[],
 *   hint?(context) -> string, cornerLabel?(context) -> string,
 *   emptySelectionHint?(context) -> string,
 *   updatePreviewNotice?(context) -> string,
 *   invalidate?(reason) -> void
 * }
 * Returns { ok, errors }; never throws.
 */
export function validateRepresentationInstance(instance) {
  const errors = [];
  if (!isPlainObject(instance)) {
    return { ok: false, errors: ["instance must be an object"] };
  }
  for (const method of REQUIRED_INSTANCE_METHODS) {
    if (typeof instance[method] !== "function") {
      errors.push(`instance.${method} must be a function`);
    }
  }
  for (const method of OPTIONAL_INSTANCE_METHODS) {
    if (instance[method] !== undefined && typeof instance[method] !== "function") {
      errors.push(`instance.${method} must be a function when present`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Effective capabilities = module-declared ∩ host-supported, with every
 * known key present (default false). Frozen; the host reads only this.
 */
export function negotiateCapabilities(moduleDescriptor, hostCapabilities = HOST_CAPABILITIES) {
  const declared = isPlainObject(moduleDescriptor?.capabilities)
    ? moduleDescriptor.capabilities : {};
  return Object.freeze(Object.fromEntries(CAPABILITY_KEYS.map(key => [
    key,
    declared[key] === true && hostCapabilities?.[key] === true,
  ])));
}

/**
 * Detached read-only views (M1-R03). The host hands modules copies of
 * bounded display data, never mutable application-owned objects. A
 * shallow Object.freeze does not stop Map/Set mutation, so map/set
 * inputs are exposed through these frozen accessor views backed by a
 * private detached copy: get/has/size/iteration work, mutation methods
 * do not exist. This is architectural isolation for trusted in-tree
 * modules, not a sandbox for untrusted code.
 */
export function createReadOnlyMapView(source, allowedKeys = null) {
  const copy = new Map();
  if (source && typeof source.get === "function") {
    const keys = allowedKeys ?? (typeof source.keys === "function" ? source.keys() : []);
    for (const key of keys) {
      if (typeof source.has === "function" ? source.has(key) : source.get(key) !== undefined) {
        copy.set(key, source.get(key));
      }
    }
  }
  return Object.freeze({
    get: key => copy.get(key),
    has: key => copy.has(key),
    get size() { return copy.size; },
    keys: () => copy.keys(),
    values: () => copy.values(),
    entries: () => copy.entries(),
    forEach: callback => copy.forEach((value, key) => callback(value, key)),
    [Symbol.iterator]: () => copy.entries(),
  });
}

export function createReadOnlySetView(source, allowedValues = null) {
  const copy = new Set();
  if (source && typeof source.has === "function") {
    const values = allowedValues ?? (typeof source.values === "function" ? source.values() : []);
    for (const value of values) {
      if (source.has(value)) copy.add(value);
    }
  }
  return Object.freeze({
    has: value => copy.has(value),
    get size() { return copy.size; },
    keys: () => copy.keys(),
    values: () => copy.values(),
    entries: () => copy.entries(),
    forEach: callback => copy.forEach(value => callback(value, value)),
    [Symbol.iterator]: () => copy.values(),
  });
}

function isIdLike(value) {
  return typeof value === "string" || typeof value === "number";
}

/**
 * Validate/sanitize a hit-test intent descriptor before the host applies
 * selection, hover, drag, or pan (M1-R03). Intents may only reference
 * displayed vertex/hyperedge ids; drag requires the nodeDragging
 * capability and a displayed vertex; info text is coerced to bounded
 * strings. Returns a fresh descriptor, or null for a malformed intent
 * (host treats null as no interaction). `info: undefined` (leave
 * tooltip) and `info: null` (clear tooltip) are preserved distinctly.
 */
export function validateInteractionIntent(intent, {
  vertexIds = new Set(),
  hyperedgeIds = new Set(),
  allowDrag = false,
} = {}) {
  if (!isPlainObject(intent)) return null;
  const vertexOk = id => isIdLike(id) && vertexIds.has(String(id));
  const hyperedgeOk = id => isIdLike(id) && hyperedgeIds.has(String(id));
  let selection = null;
  if (intent.selection != null) {
    const candidate = intent.selection;
    if (!isPlainObject(candidate)) return null;
    if (candidate.type === "vertex" && vertexOk(candidate.id)) {
      selection = { type: "vertex", id: candidate.id, toggle: candidate.toggle === true };
    } else if (candidate.type === "hyperedge" && hyperedgeOk(candidate.id)) {
      selection = { type: "hyperedge", id: candidate.id, toggle: candidate.toggle === true };
    } else {
      return null;
    }
  }
  const dragVertexId = allowDrag && vertexOk(intent.dragVertexId)
    ? intent.dragVertexId : null;
  let hover = null;
  if (intent.hover != null) {
    if (!isPlainObject(intent.hover)) return null;
    const cell = intent.hover.cell;
    hover = {
      vertexId: vertexOk(intent.hover.vertexId) ? intent.hover.vertexId : null,
      hyperedgeId: hyperedgeOk(intent.hover.hyperedgeId) ? intent.hover.hyperedgeId : null,
      cell: isPlainObject(cell) && vertexOk(cell.vertexId) && hyperedgeOk(cell.hyperedgeId)
        ? Object.freeze({ vertexId: cell.vertexId, hyperedgeId: cell.hyperedgeId })
        : null,
    };
  }
  let info;
  if (intent.info === undefined || intent.info === null) {
    info = intent.info;
  } else if (isPlainObject(intent.info)) {
    info = {
      title: String(intent.info.title ?? "").slice(0, 200),
      lines: (Array.isArray(intent.info.lines) ? intent.info.lines : [])
        .slice(0, 20).map(line => String(line).slice(0, 500)),
    };
  } else {
    return null;
  }
  return {
    kind: typeof intent.kind === "string" ? intent.kind : "none",
    selection,
    clearSelection: intent.clearSelection === true,
    startPan: intent.startPan === true,
    dragVertexId,
    hover,
    info,
  };
}
