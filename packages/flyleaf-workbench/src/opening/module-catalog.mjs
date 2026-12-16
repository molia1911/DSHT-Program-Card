import { cloneJsonValue, isPlainObject } from "./json-value.mjs";

const IDENTIFIER = /^[a-z][a-z0-9._-]{0,95}$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const PROPERTY_TYPES = new Set(["string", "number", "boolean", "json"]);

function catalogError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function normalizeProperty(id, value) {
  if (!isPlainObject(value)
    || typeof value.title !== "string"
    || !value.title.trim()
    || value.title.length > 80
    || !PROPERTY_TYPES.has(value.type)) {
    throw catalogError(
      "OPENING_MODULE_CATALOG_INVALID",
      "Module property " + id + " requires a title and supported type",
    );
  }
  return Object.freeze({
    id,
    title: value.title.trim(),
    type: value.type,
    optional: value.optional !== false,
  });
}

function normalizeModule(value, index) {
  if (!isPlainObject(value)
    || typeof value.id !== "string"
    || !IDENTIFIER.test(value.id)
    || typeof value.version !== "string"
    || !SEMVER.test(value.version)
    || typeof value.title !== "string"
    || !value.title.trim()
    || value.title.length > 80
    || !isPlainObject(value.properties)) {
    throw catalogError(
      "OPENING_MODULE_CATALOG_INVALID",
      "Module entry " + index + " is invalid",
    );
  }
  const properties = {};
  for (const [propertyId, property] of Object.entries(value.properties)) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,95}$/.test(propertyId)) {
      throw catalogError(
        "OPENING_MODULE_CATALOG_INVALID",
        "Module property IDs must be safe identifiers",
      );
    }
    properties[propertyId] = normalizeProperty(propertyId, property);
  }
  return Object.freeze({
    id: value.id,
    version: value.version,
    title: value.title.trim(),
    description: typeof value.description === "string"
      ? value.description.trim().slice(0, 400)
      : "",
    properties: Object.freeze(properties),
  });
}

export function createOpeningModuleCatalog(definitions) {
  if (!Array.isArray(definitions) || definitions.length === 0) {
    throw catalogError(
      "OPENING_MODULE_CATALOG_INVALID",
      "The opening module catalog requires at least one module",
    );
  }
  const modules = definitions.map(normalizeModule);
  const byId = new Map();
  for (const module of modules) {
    if (byId.has(module.id)) {
      throw catalogError(
        "OPENING_MODULE_CATALOG_INVALID",
        "Duplicate opening module ID: " + module.id,
      );
    }
    byId.set(module.id, module);
  }
  return Object.freeze({
    modules: Object.freeze(modules),
    get(id) {
      return byId.get(id) ?? null;
    },
    require(id) {
      const module = byId.get(id);
      if (!module) {
        throw catalogError(
          "OPENING_MODULE_NOT_SUPPORTED",
          "Opening module is not supported: " + id,
        );
      }
      return module;
    },
    snapshot() {
      return cloneJsonValue(modules);
    },
  });
}

export const OPENING_CORE_MODULES = Object.freeze([
  {
    id: "world-state",
    version: "1.0.0",
    title: "世界状态",
    description: "记录开局地点与当前处境。",
    properties: {
      location: { title: "地点", type: "string" },
      situation: { title: "处境", type: "string" },
    },
  },
  {
    id: "relationship",
    version: "1.0.0",
    title: "初始关系",
    description: "记录本局开始时的人际关系。",
    properties: {
      standing: { title: "关系", type: "string" },
      note: { title: "关系说明", type: "string" },
    },
  },
  {
    id: "route",
    version: "1.0.0",
    title: "路线",
    description: "记录本局的主路线与目标。",
    properties: {
      path: { title: "路线", type: "string" },
      goal: { title: "目标", type: "string" },
    },
  },
  {
    id: "resources",
    version: "1.0.0",
    title: "起始资源",
    description: "记录本局可携带的初始资源。",
    properties: {
      loadout: { title: "资源组合", type: "json" },
      reserve: { title: "储备", type: "number" },
    },
  },
]);

export const OPENING_CORE_MODULE_CATALOG = createOpeningModuleCatalog(OPENING_CORE_MODULES);

