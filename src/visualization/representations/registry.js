// Trusted static registry of Viz representation modules (M1).
//
// Registration is a source change: import the module here and add it to
// BUILTIN_REPRESENTATIONS. There is no runtime plugin loading of any kind
// (no marketplace, remote code, dynamic import, or eval). Registries are
// immutable values: register()/without() return a new registry, so tests
// and the host can derive reduced registries (disable/remove a renderer)
// without mutating shared state or touching other modules.

import { validateRepresentationModule } from "./contracts.js";
import { tubesRepresentation } from "./tubes.js";
import { bipartiteRepresentation } from "./bipartite.js";
import { matrixRepresentation } from "./matrix.js";

function compareModules(left, right) {
  return left.order - right.order
    || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
}

function isAvailable(moduleDescriptor) {
  return moduleDescriptor.available !== false;
}

/**
 * Build an immutable registry from module descriptors.
 * Throws on a malformed module, a duplicate id, or two modules declaring
 * the same control id with conflicting kind/default (control values live
 * in one shared host option namespace, e.g. "ordering").
 */
export function createRepresentationRegistry(modules = []) {
  if (!Array.isArray(modules)) {
    throw new TypeError("createRepresentationRegistry expects an array of modules");
  }
  const byId = new Map();
  const controlsById = new Map();
  for (const moduleDescriptor of modules) {
    const validation = validateRepresentationModule(moduleDescriptor);
    if (!validation.ok) {
      throw new TypeError(
        `invalid representation module "${moduleDescriptor?.id ?? "?"}": ${validation.errors.join("; ")}`,
      );
    }
    if (byId.has(moduleDescriptor.id)) {
      throw new TypeError(`duplicate representation id "${moduleDescriptor.id}"`);
    }
    byId.set(moduleDescriptor.id, moduleDescriptor);
    for (const control of moduleDescriptor.controls ?? []) {
      const existing = controlsById.get(control.id);
      if (existing && (existing.kind !== control.kind
        || existing.defaultValue !== control.defaultValue)) {
        throw new TypeError(
          `control "${control.id}" declared with conflicting kind/defaultValue`,
        );
      }
      if (!existing) controlsById.set(control.id, control);
    }
  }
  const ordered = Object.freeze([...byId.values()].sort(compareModules));
  const available = Object.freeze(ordered.filter(isAvailable));

  const registry = {
    /** All registered modules (including unavailable), deterministic order. */
    listAll: () => ordered,
    /** Modules the host may offer, deterministic order. */
    list: () => available,
    /** Registered module by id (even if unavailable), else undefined. */
    get: id => byId.get(id),
    has: id => byId.has(id),
    isAvailable: id => {
      const found = byId.get(id);
      return Boolean(found && isAvailable(found));
    },
    /**
     * Safe default: the available module flagged `default`, else the
     * first available module in deterministic order, else null.
     */
    defaultModule: () => available.find(m => m.default === true) ?? available[0] ?? null,
    /**
     * Resolve a requested id to an available module, falling back to the
     * safe default for unknown/unavailable ids. Null only when no module
     * is available at all (host renders its no-representation fallback).
     */
    resolve: requestedId => {
      const requested = byId.get(requestedId);
      if (requested && isAvailable(requested)) return requested;
      return registry.defaultModule();
    },
    /** Shared control descriptors across modules, first declaration wins. */
    controls: () => Object.freeze([...controlsById.values()]),
    /** New registry with one more module (duplicate ids throw). */
    register: moduleDescriptor => createRepresentationRegistry([...ordered, moduleDescriptor]),
    /** New registry without the given id (removal cannot break others). */
    without: id => createRepresentationRegistry(ordered.filter(m => m.id !== id)),
  };
  return Object.freeze(registry);
}

/**
 * Host resolution with failure isolation: a module that failed at runtime
 * (prepare/draw/hit threw) is excluded for the rest of the session and the
 * next safe module is chosen, so a broken renderer never leaves stale
 * pixels presented as current. Returns null when nothing usable remains.
 */
export function resolveActiveRepresentation(registry, requestedId, failedIds = []) {
  const failed = new Set(failedIds);
  const usable = registry.list().filter(m => !failed.has(m.id));
  if (!usable.length) return null;
  const requested = usable.find(m => m.id === requestedId);
  if (requested) return requested;
  return usable.find(m => m.default === true) ?? usable[0];
}

/**
 * Capability-constrained resolution (M1-R02): only available, non-failed
 * modules declaring `capability` are eligible, in deterministic order
 * (a compatible default wins). Returns null when no compatible module
 * exists — the host must show an explicit unavailable state rather than
 * substituting an incompatible representation.
 */
export function resolveCompatibleRepresentation(registry, capability, failedIds = []) {
  const failed = new Set(failedIds);
  const compatible = registry.list().filter(
    m => !failed.has(m.id) && m.capabilities?.[capability] === true,
  );
  if (!compatible.length) return null;
  return compatible.find(m => m.default === true) ?? compatible[0];
}

/** Legacy Line Graph resolution: legacyLineGraph capability only. */
export function resolveLegacyLineGraphRepresentation(registry, failedIds = []) {
  return resolveCompatibleRepresentation(registry, "legacyLineGraph", failedIds);
}

// Deterministic selector order: Tubes (default) · Bipartite · Matrix.
export const BUILTIN_REPRESENTATIONS = Object.freeze([
  tubesRepresentation,
  bipartiteRepresentation,
  matrixRepresentation,
]);

export const defaultRepresentationRegistry = createRepresentationRegistry(BUILTIN_REPRESENTATIONS);
