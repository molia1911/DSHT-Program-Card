const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function valueError(code, message, cause) {
  const error = new Error(message || code, cause === undefined ? undefined : { cause });
  error.code = code;
  return error;
}

export function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

export function cloneJsonValue(value, path = "$", active = new WeakSet()) {
  if (value === null || typeof value === "string" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw valueError("OPENING_JSON_INVALID", "Non-finite number at " + path);
    }
    return value;
  }
  if (typeof value !== "object") {
    throw valueError("OPENING_JSON_INVALID", "Unsupported JSON value at " + path);
  }
  if (active.has(value)) {
    throw valueError("OPENING_JSON_INVALID", "Circular value at " + path);
  }

  active.add(value);
  try {
    if (Array.isArray(value)) {
      const result = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) {
          throw valueError("OPENING_JSON_INVALID", "Sparse array at " + path);
        }
        result.push(cloneJsonValue(value[index], path + "[" + index + "]", active));
      }
      return result;
    }

    if (!isPlainObject(value)) {
      throw valueError("OPENING_JSON_INVALID", "Non-plain object at " + path);
    }
    const result = {};
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== "string") {
        throw valueError("OPENING_JSON_INVALID", "Symbol property at " + path);
      }
      if (FORBIDDEN_KEYS.has(key)) {
        throw valueError("OPENING_JSON_INVALID", "Forbidden object key at " + path);
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, "value")) {
        throw valueError("OPENING_JSON_INVALID", "Non-data property at " + path + "." + key);
      }
      result[key] = cloneJsonValue(descriptor.value, path + "." + key, active);
    }
    return result;
  } finally {
    active.delete(value);
  }
}

function canonicalValue(value) {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (isPlainObject(value)) {
    const result = {};
    for (const key of Object.keys(value).sort()) {
      result[key] = canonicalValue(value[key]);
    }
    return result;
  }
  return value;
}

export function canonicalJsonString(value) {
  return JSON.stringify(canonicalValue(cloneJsonValue(value)));
}

export function readPath(root, path) {
  let current = root;
  for (const segment of path.split(".")) {
    if (!isPlainObject(current) || !Object.hasOwn(current, segment)) return undefined;
    current = current[segment];
  }
  return current;
}

export function writePath(root, path, value) {
  const segments = path.split(".");
  let current = root;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index];
    if (FORBIDDEN_KEYS.has(segment)) {
      throw valueError("OPENING_PATH_FORBIDDEN", "Forbidden path segment");
    }
    if (!Object.hasOwn(current, segment)) current[segment] = {};
    if (!isPlainObject(current[segment])) {
      throw valueError("OPENING_PATH_CONFLICT", "Path crosses a non-object value");
    }
    current = current[segment];
  }
  const finalSegment = segments.at(-1);
  if (FORBIDDEN_KEYS.has(finalSegment)) {
    throw valueError("OPENING_PATH_FORBIDDEN", "Forbidden path segment");
  }
  current[finalSegment] = cloneJsonValue(value);
  return root;
}

