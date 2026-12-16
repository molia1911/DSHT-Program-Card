export const RUNTIME_TERMINAL_PROJECTION_SCHEMA_VERSION = 1;
export const RUNTIME_TERMINAL_PROJECTION_MAX_BYTES = 128 * 1024;
export const RUNTIME_TERMINAL_PROJECTION_MAX_CONTACTS = 16;
export const RUNTIME_TERMINAL_PROJECTION_MAX_MESSAGES = 32;

const IDENTIFIER = /^[a-z][a-z\d._-]{0,63}$/;
const SINGLE_LINE = /^[^\u0000-\u001f\u007f<>]+$/u;
const MULTI_LINE = /^[^\u0000-\u0008\u000b-\u001f\u007f<>]+$/u;

function projectionError(code, message, cause) {
  const error = new Error(
    message || code,
    cause === undefined ? undefined : { cause },
  );
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactKeys(value, allowed, label) {
  if (!isPlainObject(value)) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " must be a plain object",
    );
  }
  const keys = Object.keys(value).sort();
  const expected = [...allowed].sort();
  if (keys.length !== expected.length
    || keys.some((key, index) => key !== expected[index])) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " contains missing or unsupported fields",
    );
  }
}

function optionalKeys(value, required, optional, label) {
  if (!isPlainObject(value)) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " must be a plain object",
    );
  }
  const allowed = new Set([...required, ...optional]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + " contains an unsupported field: " + key,
      );
    }
  }
  for (const key of required) {
    if (!Object.hasOwn(value, key)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + " is missing required field: " + key,
      );
    }
  }
}

function identifier(value, label) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " is invalid",
    );
  }
  return value;
}

function boundedText(value, label, maxLength, { multiline = false } = {}) {
  if (typeof value !== "string") {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " must be a string",
    );
  }
  const normalized = value.replace(/\r\n?/g, "\n").trim();
  if (!normalized
    || normalized.length > maxLength
    || !(multiline ? MULTI_LINE : SINGLE_LINE).test(normalized)) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label + " is invalid",
    );
  }
  return normalized;
}

function utf8ByteLength(value) {
  if (typeof Buffer !== "undefined"
    && typeof Buffer.byteLength === "function") {
    return Buffer.byteLength(value, "utf8");
  }
  return new TextEncoder().encode(value).length;
}

export function validateRuntimeTerminalProjection(value) {
  if (value === undefined || value === null) return null;
  exactKeys(
    value,
    ["schemaVersion", "contacts", "messages"],
    "terminalProjection",
  );
  if (value.schemaVersion !== RUNTIME_TERMINAL_PROJECTION_SCHEMA_VERSION) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      "terminalProjection.schemaVersion is unsupported",
    );
  }
  if (!Array.isArray(value.contacts)
    || value.contacts.length > RUNTIME_TERMINAL_PROJECTION_MAX_CONTACTS) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      "terminalProjection.contacts must be an array with at most "
        + RUNTIME_TERMINAL_PROJECTION_MAX_CONTACTS + " items",
    );
  }
  const contactIds = new Set();
  const contacts = value.contacts.map((contact, index) => {
    const label = "terminalProjection.contacts[" + index + "]";
    exactKeys(contact, ["contactId", "displayName"], label);
    const contactId = identifier(contact.contactId, label + ".contactId");
    if (contactIds.has(contactId)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + ".contactId is duplicated",
      );
    }
    contactIds.add(contactId);
    return {
      contactId,
      displayName: boundedText(
        contact.displayName,
        label + ".displayName",
        80,
      ),
    };
  });
  if (!Array.isArray(value.messages)
    || value.messages.length > RUNTIME_TERMINAL_PROJECTION_MAX_MESSAGES) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      "terminalProjection.messages must be an array with at most "
        + RUNTIME_TERMINAL_PROJECTION_MAX_MESSAGES + " items",
    );
  }
  const messageIds = new Set();
  const messages = value.messages.map((message, index) => {
    const label = "terminalProjection.messages[" + index + "]";
    optionalKeys(
      message,
      ["messageId", "contactId", "direction", "text"],
      ["time", "turn"],
      label,
    );
    const messageId = identifier(message.messageId, label + ".messageId");
    if (messageIds.has(messageId)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + ".messageId is duplicated",
      );
    }
    messageIds.add(messageId);
    const contactId = identifier(message.contactId, label + ".contactId");
    if (!contactIds.has(contactId)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + ".contactId references an unknown contact",
      );
    }
    if (!["incoming", "outgoing"].includes(message.direction)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + ".direction must be incoming or outgoing",
      );
    }
    if (message.turn !== undefined
      && (!Number.isSafeInteger(message.turn) || message.turn < 0)) {
      throw projectionError(
        "RUNTIME_TERMINAL_PROJECTION_INVALID",
        label + ".turn must be a non-negative safe integer",
      );
    }
    return {
      messageId,
      contactId,
      direction: message.direction,
      text: boundedText(message.text, label + ".text", 1000, {
        multiline: true,
      }),
      ...(message.time === undefined
        ? {}
        : { time: boundedText(message.time, label + ".time", 40) }),
      ...(message.turn === undefined ? {} : { turn: message.turn }),
    };
  });
  const projection = {
    schemaVersion: RUNTIME_TERMINAL_PROJECTION_SCHEMA_VERSION,
    contacts,
    messages,
  };
  if (utf8ByteLength(JSON.stringify(projection))
    > RUNTIME_TERMINAL_PROJECTION_MAX_BYTES) {
    throw projectionError(
      "RUNTIME_TERMINAL_PROJECTION_INVALID",
      "terminalProjection exceeds its 128 KiB limit",
    );
  }
  return projection;
}
