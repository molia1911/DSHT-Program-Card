import { createHash } from "node:crypto";
import {
  canonicalJsonString,
  cloneJsonValue,
  isPlainObject,
} from "./json-value.mjs";

const IDENTIFIER = /^[a-z][a-z0-9._-]{0,95}$/;
const FIELD_KEY = /^[a-z][a-z0-9_]{0,31}$/;
const PATH = /^[A-Za-z_][A-Za-z0-9_-]*(?:\.[A-Za-z_][A-Za-z0-9_-]*)*$/;
const SEMVER = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const FIELD_TYPES = new Set([
  "name",
  "text",
  "choice",
  "multi",
  "slider",
  "toggle",
  "note",
  "group",
]);
const VALUE_FIELD_TYPES = new Set([
  "name",
  "text",
  "choice",
  "multi",
  "slider",
  "toggle",
]);
const FORBIDDEN_SEGMENTS = new Set(["__proto__", "prototype", "constructor"]);

function declarationError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function fail(path, message) {
  const error = declarationError(
    "OPENING_DECLARATION_INVALID",
    path + ": " + message,
  );
  error.path = path;
  throw error;
}

function exactKeys(value, allowed, path) {
  const actual = Object.keys(value).sort();
  const expected = [...allowed].sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    fail(path, "contains missing or unsupported fields");
  }
}

function allowedKeys(value, allowed, path) {
  const permitted = new Set(allowed);
  if (Object.keys(value).some(key => !permitted.has(key))) {
    fail(path, "contains unsupported fields");
  }
}

function boundedString(value, path, maxLength, { required = false } = {}) {
  if (typeof value !== "string" || (required && !value.trim()) || value.length > maxLength) {
    fail(path, "must be a string within its allowed length");
  }
  return value;
}

function scalar(value) {
  return value === null
    || typeof value === "string"
    || typeof value === "boolean"
    || (typeof value === "number" && Number.isFinite(value));
}

function scalarKey(value) {
  if (typeof value === "boolean") return ["boolean", value];
  if (typeof value === "number") return ["number", value];
  if (typeof value === "string") return ["string", value];
  return null;
}

function optionValue(option) {
  return typeof option === "string" ? option : option.value;
}

function normalizeBinding(value, path, declaredModuleIds, moduleCatalog) {
  if (!isPlainObject(value)) fail(path, "must be an object");
  exactKeys(value, ["target", "path", "module"], path);
  if (!["values", "module", "initialConditions"].includes(value.target)) {
    fail(path + ".target", "must be values, module, or initialConditions");
  }
  if (typeof value.path !== "string" || value.path.length > 240 || !PATH.test(value.path)) {
    fail(path + ".path", "must be a safe dotted path");
  }
  const segments = value.path.split(".");
  if (segments.some(segment => FORBIDDEN_SEGMENTS.has(segment))) {
    fail(path + ".path", "must not contain prototype keys");
  }
  if (value.target === "module") {
    if (typeof value.module !== "string" || !IDENTIFIER.test(value.module)) {
      fail(path + ".module", "is required for a module binding");
    }
    if (!declaredModuleIds.has(value.module)) {
      fail(path + ".module", "must be declared by the Profile");
    }
    const module = moduleCatalog.require(value.module);
    const descriptor = module.properties[segments[0]];
    if (!descriptor) {
      fail(path + ".path", "does not exist in module " + value.module);
    }
    if (segments.length > 1 && descriptor.type !== "json") {
      fail(path + ".path", "cannot traverse a non-JSON module property");
    }
    return Object.freeze({
      target: value.target,
      module: value.module,
      path: value.path,
    });
  }
  if (Object.hasOwn(value, "module")) {
    fail(path + ".module", "is only valid for a module binding");
  }
  return Object.freeze({ target: value.target, path: value.path });
}

function normalizeOption(value, path, declaredModuleIds, moduleCatalog) {
  if (typeof value === "string") {
    if (!value || value.length > 80) fail(path, "is invalid");
    return Object.freeze({ value, label: value });
  }
  if (!isPlainObject(value)) fail(path, "must be a string or object");
  allowedKeys(value, ["value", "label", "desc", "text", "binding"], path);
  if (!scalar(value.value)
    || value.value === null
    || !scalarKey(value.value)) {
    fail(path + ".value", "must be a stable scalar value");
  }
  const label = boundedString(value.label, path + ".label", 80, { required: true });
  const normalized = { value: value.value, label };
  if (Object.hasOwn(value, "desc")) {
    normalized.desc = boundedString(value.desc, path + ".desc", 300);
  }
  if (Object.hasOwn(value, "text")) {
    normalized.text = boundedString(value.text, path + ".text", 4_000);
  }
  if (Object.hasOwn(value, "binding")) {
    normalized.binding = normalizeBinding(
      value.binding,
      path + ".binding",
      declaredModuleIds,
      moduleCatalog,
    );
  }
  return Object.freeze(normalized);
}

function normalizeCondition(value, path, previousValueFields) {
  if (!isPlainObject(value) || Object.keys(value).length > 8) {
    fail(path, "must be an object with at most 8 conditions");
  }
  const result = {};
  for (const [key, expected] of Object.entries(value)) {
    if (!FIELD_KEY.test(key) || !previousValueFields.has(key)) {
      fail(path + "." + key, "must reference an earlier value-producing field");
    }
    if (Array.isArray(expected)) {
      if (expected.length < 1
        || expected.length > 16
        || expected.some(item => !scalar(item) || item === null)) {
        fail(path + "." + key, "must be a non-empty scalar array");
      }
      result[key] = [...expected];
    } else {
      if (!scalar(expected) || expected === null) {
        fail(path + "." + key, "must be a scalar or scalar array");
      }
      result[key] = expected;
    }
  }
  return Object.freeze(result);
}

function validateDefault(field, options, path) {
  if (!Object.hasOwn(field, "default")) return;
  const value = field.default;
  if (["note", "group"].includes(field.type)) {
    fail(path + ".default", "is not valid for a display-only field");
  }
  if (["name", "text"].includes(field.type)) {
    if (typeof value !== "string") fail(path + ".default", "must be a string");
    return;
  }
  if (field.type === "toggle") {
    if (typeof value !== "boolean") fail(path + ".default", "must be a boolean");
    return;
  }
  if (field.type === "slider") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      fail(path + ".default", "must be a number");
    }
    if ((Object.hasOwn(field, "min") && value < field.min)
      || (Object.hasOwn(field, "max") && value > field.max)) {
      fail(path + ".default", "must be within the slider range");
    }
    return;
  }
  if (field.type === "choice") {
    const values = new Set(options.map(option => JSON.stringify(scalarKey(optionValue(option)))));
    if (!values.has(JSON.stringify(scalarKey(value)))) {
      fail(path + ".default", "must match an option value");
    }
    return;
  }
  if (field.type === "multi") {
    if (!Array.isArray(value)) fail(path + ".default", "must be an array");
    const keys = value.map(item => JSON.stringify(scalarKey(item)));
    if (new Set(keys).size !== keys.length) {
      fail(path + ".default", "must not contain duplicate values");
    }
    const values = new Set(options.map(option => JSON.stringify(scalarKey(optionValue(option)))));
    if (keys.some(key => !values.has(key))) {
      fail(path + ".default", "must contain only option values");
    }
  }
}

function normalizeField(value, path, previousValueFields, declaredModuleIds, moduleCatalog) {
  if (!isPlainObject(value)) fail(path, "must be an object");
  allowedKeys(value, [
    "key",
    "type",
    "label",
    "help",
    "required",
    "default",
    "when",
    "binding",
    "placeholder",
    "multiline",
    "maxLength",
    "options",
    "min",
    "max",
    "step",
    "points",
    "text",
  ], path);
  if (typeof value.key !== "string" || !FIELD_KEY.test(value.key)) {
    fail(path + ".key", "must be a lowercase field key");
  }
  if (!FIELD_TYPES.has(value.type)) fail(path + ".type", "is unsupported");
  const field = {
    key: value.key,
    type: value.type,
    label: boundedString(value.label, path + ".label", 80, { required: true }),
  };
  if (Object.hasOwn(value, "help")) {
    field.help = boundedString(value.help, path + ".help", 300);
  }
  if (Object.hasOwn(value, "required")) {
    if (typeof value.required !== "boolean") fail(path + ".required", "must be boolean");
    field.required = value.required;
  }
  if (Object.hasOwn(value, "when")) {
    field.when = normalizeCondition(value.when, path + ".when", previousValueFields);
  }
  if (Object.hasOwn(value, "binding")) {
    field.binding = normalizeBinding(
      value.binding,
      path + ".binding",
      declaredModuleIds,
      moduleCatalog,
    );
  }
  if (Object.hasOwn(value, "placeholder")) {
    field.placeholder = boundedString(value.placeholder, path + ".placeholder", 120);
  }
  if (Object.hasOwn(value, "multiline")) {
    if (typeof value.multiline !== "boolean") fail(path + ".multiline", "must be boolean");
    field.multiline = value.multiline;
  }
  if (Object.hasOwn(value, "maxLength")) {
    if (!Number.isSafeInteger(value.maxLength) || value.maxLength < 1 || value.maxLength > 4_000) {
      fail(path + ".maxLength", "must be an integer from 1 to 4000");
    }
    field.maxLength = value.maxLength;
  }
  if (Object.hasOwn(value, "options")) {
    if (!Array.isArray(value.options)
      || value.options.length < 1
      || value.options.length > 40) {
      fail(path + ".options", "must contain 1 to 40 items");
    }
    field.options = value.options.map((option, index) =>
      normalizeOption(option, path + ".options[" + index + "]", declaredModuleIds, moduleCatalog));
    const keys = field.options.map(option => JSON.stringify(scalarKey(option.value)));
    if (new Set(keys).size !== keys.length) {
      fail(path + ".options", "must contain unique values");
    }
  }
  for (const name of ["min", "max", "step", "points"]) {
    if (!Object.hasOwn(value, name)) continue;
    if (typeof value[name] !== "number" || !Number.isFinite(value[name])) {
      fail(path + "." + name, "must be a finite number");
    }
    field[name] = value[name];
  }
  if (Object.hasOwn(value, "text")) {
    field.text = boundedString(value.text, path + ".text", 4_000);
  }
  if (Object.hasOwn(value, "default")) {
    field.default = cloneJsonValue(value.default);
  }
  if (field.type === "note" && !field.text) fail(path + ".text", "is required for note fields");
  if (field.type === "group" && !field.text && !field.help) {
    fail(path + ".text", "or help is required for group fields");
  }
  if (["choice", "multi"].includes(field.type) && !field.options) {
    fail(path + ".options", "is required for choice and multi fields");
  }
  if (field.type === "slider") {
    if (!Number.isFinite(field.min) || !Number.isFinite(field.max) || field.min >= field.max) {
      fail(path, "slider fields require min < max");
    }
    if (field.step !== undefined && field.step <= 0) {
      fail(path + ".step", "must be positive");
    }
  }
  validateDefault(field, field.options ?? [], path);
  return Object.freeze(field);
}

function normalizeProfile(value, path, moduleCatalog) {
  if (!isPlainObject(value)) fail(path, "must be an object");
  allowedKeys(value, [
    "id",
    "version",
    "title",
    "intro",
    "sourceSelection",
    "modules",
    "fields",
    "initialConditions",
  ], path);
  if (typeof value.id !== "string" || !IDENTIFIER.test(value.id)) {
    fail(path + ".id", "must be a stable lowercase identifier");
  }
  if (typeof value.version !== "string" || !SEMVER.test(value.version)) {
    fail(path + ".version", "must be an exact SemVer version");
  }
  const title = boundedString(value.title, path + ".title", 80, { required: true });
  const profile = {
    id: value.id,
    version: value.version,
    title,
    status: "available",
  };
  if (Object.hasOwn(value, "intro")) {
    profile.intro = boundedString(value.intro, path + ".intro", 600);
  }
  if (Object.hasOwn(value, "sourceSelection")) {
    if (!["none", "optional", "required"].includes(value.sourceSelection)) {
      fail(path + ".sourceSelection", "must be none, optional, or required");
    }
    profile.sourceSelection = value.sourceSelection;
  } else {
    profile.sourceSelection = "optional";
  }

  const modules = value.modules ?? {};
  if (!isPlainObject(modules)) fail(path + ".modules", "must be an object");
  allowedKeys(modules, ["required", "optional"], path + ".modules");
  const normalizeModuleList = (input, name) => {
    if (input === undefined) return [];
    if (!Array.isArray(input) || input.length > 32
      || input.some(id => typeof id !== "string" || !IDENTIFIER.test(id))
      || new Set(input).size !== input.length) {
      fail(path + ".modules." + name, "must contain unique module identifiers");
    }
    for (const id of input) moduleCatalog.require(id);
    return [...input];
  };
  const required = normalizeModuleList(modules.required, "required");
  const optional = normalizeModuleList(modules.optional, "optional");
  if (required.some(id => optional.includes(id))) {
    fail(path + ".modules", "required and optional modules must not overlap");
  }
  profile.modules = Object.freeze({ required, optional });
  const declaredModuleIds = new Set([...required, ...optional]);

  if (!Array.isArray(value.fields) || value.fields.length > 40) {
    fail(path + ".fields", "must be an array with at most 40 items");
  }
  const fieldKeys = new Set();
  const previousValueFields = new Set();
  profile.fields = [];
  let nameCount = 0;
  for (let index = 0; index < value.fields.length; index += 1) {
    const field = normalizeField(
      value.fields[index],
      path + ".fields[" + index + "]",
      previousValueFields,
      declaredModuleIds,
      moduleCatalog,
    );
    if (fieldKeys.has(field.key)) fail(path + ".fields", "contains duplicate field keys");
    fieldKeys.add(field.key);
    if (field.type === "name") nameCount += 1;
    if (nameCount > 1) fail(path + ".fields", "must contain at most one name field");
    profile.fields.push(field);
    if (VALUE_FIELD_TYPES.has(field.type)) previousValueFields.add(field.key);
  }
  profile.fields = Object.freeze(profile.fields);

  if (Object.hasOwn(value, "initialConditions")) {
    if (!isPlainObject(value.initialConditions)
      || Object.keys(value.initialConditions).length > 64) {
      fail(path + ".initialConditions", "must be an object with at most 64 keys");
    }
    profile.initialConditions = cloneJsonValue(value.initialConditions);
  } else {
    profile.initialConditions = {};
  }
  return Object.freeze(profile);
}

export function parseOpeningCardDeclaration(value, { moduleCatalog } = {}) {
  if (!moduleCatalog || typeof moduleCatalog.require !== "function") {
    throw new TypeError("Opening declaration parsing requires a trusted module catalog");
  }
  const declaration = cloneJsonValue(value);
  if (!isPlainObject(declaration)) {
    throw declarationError("OPENING_DECLARATION_INVALID", "Card declaration must be an object");
  }
  exactKeys(declaration, ["schemaVersion", "kind", "opening"], "$");
  if (declaration.schemaVersion !== 2 || declaration.kind !== "program-driven-card") {
    throw declarationError(
      "OPENING_DECLARATION_UNSUPPORTED",
      "Opening declarations require schemaVersion 2 and kind program-driven-card",
    );
  }
  if (!isPlainObject(declaration.opening)) fail("$.opening", "must be an object");
  exactKeys(declaration.opening, ["consumer", "profiles"], "$.opening");
  if (!isPlainObject(declaration.opening.consumer)) {
    fail("$.opening.consumer", "must be an object");
  }
  exactKeys(declaration.opening.consumer, ["id", "version"], "$.opening.consumer");
  if (declaration.opening.consumer.id !== "flyleaf.opening-consumer"
    || declaration.opening.consumer.version !== 1) {
    fail("$.opening.consumer", "must use flyleaf.opening-consumer version 1");
  }
  if (!Array.isArray(declaration.opening.profiles)
    || declaration.opening.profiles.length < 1
    || declaration.opening.profiles.length > 8) {
    fail("$.opening.profiles", "must contain 1 to 8 Profiles");
  }
  const profiles = declaration.opening.profiles.map((profile, index) =>
    normalizeProfile(profile, "$.opening.profiles[" + index + "]", moduleCatalog));
  const ids = profiles.map(profile => profile.id);
  if (new Set(ids).size !== ids.length) {
    fail("$.opening.profiles", "must contain unique Profile IDs");
  }
  declaration.opening.profiles = profiles;
  const normalized = Object.freeze({
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: Object.freeze({
      consumer: Object.freeze({ id: "flyleaf.opening-consumer", version: 1 }),
      profiles: Object.freeze(profiles),
    }),
  });
  const fingerprint = "sha256:" + createHash("sha256")
    .update(canonicalJsonString(normalized), "utf8")
    .digest("hex");
  return Object.freeze({
    declaration: normalized,
    fingerprint,
    profiles: normalized.opening.profiles,
  });
}

export function openingProfileSummaries(profileOrProfiles) {
  const profiles = Array.isArray(profileOrProfiles)
    ? profileOrProfiles
    : [profileOrProfiles];
  return profiles.map(profile => ({
    id: profile.id,
    version: profile.version,
    title: profile.title,
    intro: profile.intro ?? "",
    sourceSelection: profile.sourceSelection,
    fieldCount: profile.fields.length,
  }));
}

