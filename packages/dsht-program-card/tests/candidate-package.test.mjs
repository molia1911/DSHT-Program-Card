import test from "node:test";
import assert from "node:assert/strict";
import { readFile, rm, stat } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import {
  buildCandidatePackage,
} from "../../../scripts/build-candidate-package.mjs";

test("candidate package is self-contained and uses the declarative default runtime", async (t) => {
  const result = await buildCandidatePackage({
    version: "0.1.0-rc.1-test",
  });
  t.after(async () => {
    await rm(result.outputDirectory, { recursive: true, force: true });
  });

  assert.equal(result.packageName, "dsht-program-card");
  assert.equal(result.classification, "technical-preview");
  assert.match(result.archiveSha256, /^[a-f0-9]{64}$/);
  assert.ok((await stat(result.archive)).size > 0);

  const packageModule = await import(
    pathToFileURL(result.packageDirectory + "/index.mjs").href
  );
  assert.equal(packageModule.defaultRuntime, "declarative-opening");
  assert.equal(packageModule.default.name, "dsht-program-card");
  assert.deepEqual([...packageModule.default.inject], ["tavern"]);

  const client = await readFile(
    result.packageDirectory + "/client.js",
    "utf8",
  );
  assert.match(client, /registerOpeningSetupGateClient/);
  assert.match(client, /defaultEnabled: false/);
  assert.doesNotMatch(client, /\.\.\/\.\.\/packages/);

  const candidate = JSON.parse(await readFile(
    result.packageDirectory + "/candidate.json",
    "utf8",
  ));
  assert.equal(candidate.productionProfile, null);
  assert.deepEqual(candidate.profilesIncluded, []);
  assert.equal(candidate.publishable, false);
  assert.match(candidate.packageDigest, /^sha256:[a-f0-9]{64}$/);
});

test("candidate package refuses to replace the repository", async () => {
  await assert.rejects(
    buildCandidatePackage({
      outputDirectory: process.cwd(),
      force: true,
    }),
    /outside the repository/,
  );
});
