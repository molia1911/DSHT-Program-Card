import test from "node:test";
import assert from "node:assert/strict";

import {
  RUNTIME_TERMINAL_PROJECTION_MAX_CONTACTS,
  RUNTIME_TERMINAL_PROJECTION_MAX_MESSAGES,
  validateRuntimeTerminalProjection,
} from "../src/services/runtime-terminal-projection.mjs";

function validProjection(overrides = {}) {
  return {
    schemaVersion: 1,
    contacts: [
      { contactId: "contact-1", displayName: "旧友" },
      { contactId: "contact-2", displayName: "旅店掌柜" },
    ],
    messages: [
      {
        messageId: "message-1",
        contactId: "contact-1",
        direction: "incoming",
        text: "今晚别走远。\r\n海边会起雾。",
        time: "22:10",
        turn: 1,
      },
      {
        messageId: "message-2",
        contactId: "contact-2",
        direction: "outgoing",
        text: "知道了。",
      },
    ],
    ...overrides,
  };
}

test("terminal projection accepts bounded contacts and read-only messages", () => {
  const projection = validateRuntimeTerminalProjection(validProjection());
  assert.equal(projection.schemaVersion, 1);
  assert.equal(projection.contacts.length, 2);
  assert.equal(projection.messages.length, 2);
  assert.equal(
    projection.messages[0].text,
    "今晚别走远。\n海边会起雾。",
  );
  assert.equal(projection.messages[1].time, undefined);
  assert.deepEqual(
    validateRuntimeTerminalProjection({
      schemaVersion: 1,
      contacts: [],
      messages: [],
    }),
    { schemaVersion: 1, contacts: [], messages: [] },
  );
  assert.equal(validateRuntimeTerminalProjection(null), null);
});

test("terminal projection rejects executable markup, unknown fields and invalid references", () => {
  const invalid = [
    {
      value: validProjection({ schemaVersion: 2 }),
      label: "version",
    },
    {
      value: validProjection({ html: "<script>alert(1)</script>" }),
      label: "unknown top-level field",
    },
    {
      value: validProjection({
        contacts: [{ contactId: "contact-1", displayName: "<b>旧友</b>" }],
        messages: [],
      }),
      label: "markup in displayName",
    },
    {
      value: validProjection({
        messages: [{
          messageId: "message-1",
          contactId: "missing",
          direction: "incoming",
          text: "你好",
        }],
      }),
      label: "dangling contact",
    },
    {
      value: validProjection({
        messages: [{
          messageId: "message-1",
          contactId: "contact-1",
          direction: "system",
          text: "你好",
        }],
      }),
      label: "direction",
    },
    {
      value: validProjection({
        messages: [{
          messageId: "message-1",
          contactId: "contact-1",
          direction: "incoming",
          text: "你好",
          time: "22:10\n第二行",
        }],
      }),
      label: "multi-line time",
    },
    {
      value: validProjection({
        messages: [{
          messageId: "message-1",
          contactId: "contact-1",
          direction: "incoming",
          text: "你好",
          turn: -1,
        }],
      }),
      label: "negative turn",
    },
    {
      value: validProjection({
        messages: [{
          messageId: "message-1",
          contactId: "contact-1",
          direction: "incoming",
          text: "你好",
          url: "javascript:alert(1)",
        }],
      }),
      label: "message URL field",
    },
    {
      value: validProjection({
        contacts: Array.from(
          { length: RUNTIME_TERMINAL_PROJECTION_MAX_CONTACTS + 1 },
          (_, index) => ({
            contactId: "contact-" + index,
            displayName: "联系人 " + index,
          }),
        ),
      }),
      label: "contact limit",
    },
    {
      value: validProjection({
        messages: Array.from(
          { length: RUNTIME_TERMINAL_PROJECTION_MAX_MESSAGES + 1 },
          (_, index) => ({
            messageId: "message-" + index,
            contactId: "contact-1",
            direction: "incoming",
            text: "消息 " + index,
          }),
        ),
      }),
      label: "message limit",
    },
  ];
  for (const { value, label } of invalid) {
    assert.throws(
      () => validateRuntimeTerminalProjection(value),
      error => error.code === "RUNTIME_TERMINAL_PROJECTION_INVALID",
      label,
    );
  }
});

test("terminal projection rejects duplicate IDs and control characters", () => {
  assert.throws(
    () => validateRuntimeTerminalProjection(validProjection({
      contacts: [
        { contactId: "contact-1", displayName: "旧友" },
        { contactId: "contact-1", displayName: "掌柜" },
      ],
      messages: [],
    })),
    error => error.code === "RUNTIME_TERMINAL_PROJECTION_INVALID",
  );
  assert.throws(
    () => validateRuntimeTerminalProjection(validProjection({
      messages: [{
        messageId: "message-1",
        contactId: "contact-1",
        direction: "incoming",
        text: "坏\u0007消息",
      }],
    })),
    error => error.code === "RUNTIME_TERMINAL_PROJECTION_INVALID",
  );
});
