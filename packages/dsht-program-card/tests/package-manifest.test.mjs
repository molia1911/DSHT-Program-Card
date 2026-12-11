import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const packageJsonUrl = new URL("../package.json", import.meta.url);

test("package manifest exposes the browser half to DSH", async () => {
  const packageJson = JSON.parse(await readFile(packageJsonUrl, "utf8"));

  assert.equal(packageJson.name, "dsht-program-card");
  assert.equal(packageJson.private, true);
  assert.equal(packageJson.exports["."], "./index.mjs");
  assert.equal(packageJson.exports["./client"], "./client.js");
  assert.deepEqual(packageJson.files, [
    "index.mjs",
    "client.js",
    "src/",
  ]);
  assert.deepEqual(packageJson.dsh?.client, {
    platform: "web",
    inject: [
      "dsh-tavern-plugin",
    ],
  });
});
