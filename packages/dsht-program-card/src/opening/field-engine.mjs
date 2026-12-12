import {
  cloneJsonValue,
  isPlainObject,
  writePath,
} from "./json-value.mjs";

const VALUE_FIELD_TYPES = new Set([
  "name",
  "text",
  "choice",
  "multi",
  "slider",
  "toggle",
]);

function fieldError(code, message) {
  const error = new Error(message || code);
  error.code = code;
  return error;
}

function scalarKey(value) {
  if (typeof value === "boolean") return JSON.stringify(["boolean", value]);
  if (typeof value === "number") return JSON.stringify(["number", value]);
  if (typeof value === "string") return JSON.stringify(["string", value]);
  return null;
}

function optionValue(option) {
  return typeof option === "string" ? option : option.value;
}

function conditionMatches(expected, actual) {
  const expectedValues = Array.isArray(expected) ? expected : [expected];
  const actualValues = Array.isArray(actual) ? actual : [actual];
  if (actual === undefined) return false;
  return actualValues.some(value => expectedValues.some(item => item === value));
}

export function fieldConditionMatches(field, values) {
  if (!field.when) return true;
  return Object.entries(field.when).every(([key, expected]) =>
    conditionMatches(expected, values?.[key]));
}

export function visibleOpeningFields(profile, values = {}) {
  const visible = new Map();
  const visibleFields = [];
  const visibleValues = {};
  for (const field of profile.fields) {
    if (!fieldConditionMatches(field, visibleValues)) continue;
    visible.set(field.key, field);
    visibleFields.push(field);
    if (VALUE_FIELD_TYPES.has(field.type) && Object.hasOwn(values, field.key)) {
      visibleValues[field.key] = values[field.key];
    }
  }
  return { visible, visibleFields };
}

export function initialOpeningValues(profile, storedValues = null) {
  const values = isPlainObject(storedValues)
    ? cloneJsonValue(storedValues)
    : {};
  for (const field of profile.fields) {
    if (!VALUE_FIELD_TYPES.has(field.type)
      || Object.hasOwn(values, field.key)
      || !fieldConditionMatches(field, values)) {
      continue;
    }
    if (Object.hasOwn(field, "default")) {
      values[field.key] = cloneJsonValue(field.default);
    } else if (field.type === "toggle") {
      values[field.key] = false;
    } else if (field.type === "multi") {
      values[field.key] = [];
    }
  }
  return values;
}

function validateFieldValue(field, value, { allowIncomplete }) {
  const required = field.required === true || field.type === "name";
  if (value === undefined || value === null || value === "") {
    if (required && !allowIncomplete) {
      throw fieldError("OPENING_FIELD_REQUIRED", "Field is required: " + field.key);
    }
    return undefined;
  }
  if (field.type === "name" || field.type === "text") {
    if (typeof value !== "string") {
      throw fieldError("OPENING_FIELD_TYPE_INVALID", "Field must be text: " + field.key);
    }
    const limit = field.maxLength ?? 4_000;
    if (value.length > limit) {
      throw fieldError("OPENING_FIELD_TOO_LONG", "Field exceeds its length limit: " + field.key);
    }
    return value;
  }
  if (field.type === "toggle") {
    if (typeof value !== "boolean") {
      throw fieldError("OPENING_FIELD_TYPE_INVALID", "Field must be boolean: " + field.key);
    }
    return value;
  }
  if (field.type === "slider") {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw fieldError("OPENING_FIELD_TYPE_INVALID", "Field must be numeric: " + field.key);
    }
    if ((field.min !== undefined && value < field.min)
      || (field.max !== undefined && value > field.max)) {
      throw fieldError("OPENING_FIELD_RANGE_INVALID", "Field is outside its range: " + field.key);
    }
    if (field.step !== undefined) {
      const base = field.min ?? 0;
      const steps = (value - base) / field.step;
      if (Math.abs(steps - Math.round(steps)) > 1e-9) {
        throw fieldError("OPENING_FIELD_STEP_INVALID", "Field does not match its step: " + field.key);
      }
    }
    return value;
  }
  const optionKeys = new Set(field.options.map(option => scalarKey(optionValue(option))));
  if (field.type === "choice") {
    const key = scalarKey(value);
    if (!key || !optionKeys.has(key)) {
      throw fieldError("OPENING_FIELD_CHOICE_INVALID", "Field has an unknown option: " + field.key);
    }
    return cloneJsonValue(value);
  }
  if (field.type === "multi") {
    if (!Array.isArray(value)
      || value.some(item => {
        const key = scalarKey(item);
        return !key || !optionKeys.has(key);
      })) {
      throw fieldError("OPENING_FIELD_CHOICE_INVALID", "Field has unknown multi values: " + field.key);
    }
    const keys = value.map(scalarKey);
    if (new Set(keys).size !== keys.length) {
      throw fieldError("OPENING_FIELD_CHOICE_INVALID", "Field has duplicate multi values: " + field.key);
    }
    if ((field.min !== undefined && value.length < field.min)
      || (field.max !== undefined && value.length > field.max)) {
      throw fieldError("OPENING_FIELD_RANGE_INVALID", "Field is outside its selection range: " + field.key);
    }
    return cloneJsonValue(value);
  }
  return undefined;
}

function normalizeModules(profile, selectedOptional, moduleCatalog) {
  const required = profile.modules?.required ?? [];
  const optional = profile.modules?.optional ?? [];
  const selected = selectedOptional === undefined ? [] : selectedOptional;
  if (!Array.isArray(selected)
    || selected.some(id => typeof id !== "string")
    || new Set(selected).size !== selected.length) {
    throw fieldError("OPENING_MODULE_SELECTION_INVALID", "Optional module selection must be a unique string array");
  }
  for (const id of selected) {
    if (!optional.includes(id)) {
      throw fieldError("OPENING_MODULE_SELECTION_INVALID", "Optional module is not available: " + id);
    }
  }
  const enabled = [...required, ...selected.filter(id => !required.includes(id))];
  const data = {};
  for (const id of enabled) {
    moduleCatalog.require(id);
    data[id] = {};
  }
  return { enabled, selected: selected.filter(id => optional.includes(id)), data };
}

function applyBinding(binding, value, target) {
  if (!binding) return;
  if (binding.target === "module") {
    if (!Object.hasOwn(target.modules, binding.module)) return;
    writePath(target.modules[binding.module], binding.path, value);
    return;
  }
  if (binding.target === "initialConditions") {
    writePath(target.initialConditions, binding.path, value);
  }
}

export function normalizeOpeningDraft({
  profile,
  values,
  selectedOptionalModules = [],
  moduleCatalog,
  allowIncomplete = true,
} = {}) {
  if (!profile || !moduleCatalog) {
    throw new TypeError("Opening draft normalization requires a Profile and module catalog");
  }
  if (values !== undefined && !isPlainObject(values)) {
    throw fieldError("OPENING_FIELD_VALUES_INVALID", "Opening field values must be an object");
  }
  const input = initialOpeningValues(profile, values ?? {});
  const knownKeys = new Set(profile.fields.map(field => field.key));
  for (const key of Object.keys(input)) {
    if (!knownKeys.has(key)) {
      throw fieldError("OPENING_FIELD_UNKNOWN", "Unknown opening field: " + key);
    }
  }

  const normalizedValues = {};
  for (const field of profile.fields) {
    if (!VALUE_FIELD_TYPES.has(field.type)) continue;
    if (!fieldConditionMatches(field, normalizedValues)) continue;
    const normalized = validateFieldValue(
      field,
      Object.hasOwn(input, field.key) ? input[field.key] : undefined,
      { allowIncomplete },
    );
    if (normalized !== undefined) normalizedValues[field.key] = normalized;
  }

  const modules = normalizeModules(
    profile,
    selectedOptionalModules,
    moduleCatalog,
  );
  const target = {
    values: cloneJsonValue(normalizedValues),
    initialConditions: cloneJsonValue(profile.initialConditions ?? {}),
    modules: modules.data,
  };
  for (const field of profile.fields) {
    if (!VALUE_FIELD_TYPES.has(field.type)
      || !Object.hasOwn(normalizedValues, field.key)) {
      continue;
    }
    const value = normalizedValues[field.key];
    applyBinding(field.binding, value, target);
    if (field.type === "choice" && field.options) {
      const selected = field.options.find(option => optionValue(option) === value);
      applyBinding(selected?.binding, value, target);
    } else if (field.type === "multi" && field.options) {
      for (const item of value) {
        const selected = field.options.find(option => optionValue(option) === item);
        applyBinding(selected?.binding, item, target);
      }
    }
  }

  return Object.freeze({
    values: Object.freeze(target.values),
    enabledModules: Object.freeze(modules.enabled),
    selectedOptionalModules: Object.freeze(modules.selected),
    modules: Object.freeze(target.modules),
    initialConditions: Object.freeze(target.initialConditions),
  });
}

