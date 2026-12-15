import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile, rm, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  buildCandidatePackage,
} from "../../../scripts/build-candidate-package.mjs";

test("candidate package is self-contained and uses the declarative default runtime", async (t) => {
  const version = "0.1.0-rc.1-test";
  const result = await buildCandidatePackage({
    version,
  });
  t.after(async () => {
    await rm(result.outputDirectory, { recursive: true, force: true });
  });

  assert.equal(result.packageName, "dsht-program-card");
  assert.equal(result.packageVersion, version);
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
  assert.equal(candidate.packageVersion, version);
  assert.equal(candidate.productionProfile, null);
  assert.deepEqual(candidate.profilesIncluded, []);
  assert.equal(candidate.publishable, false);
  assert.equal(candidate.releaseChannel, "invited-internal-beta");
  assert.equal(candidate.publicRelease, false);
  assert.equal(candidate.licenseStatus, "unresolved");
  assert.deepEqual(candidate.requirements, {
    node: ">=24",
    host: "DSH Tavern 3.7.0+ with persistent gameModeHandoff readback",
    hostCapabilities: ["gameModeHandoff@1"],
  });
  assert.deepEqual(candidate.compatibility, {
    ownRuntime: "scene-core-reference-consumer",
    hostGameModeHandoff: "verified-v1-test-only-target",
    verifiedHostCommit: "a540d1116a7e3f333fd3d194487e0d0fa66af0ab",
    thirdPartyAdapters: "not-verified",
  });
  assert.ok(Array.isArray(candidate.knownLimitations));
  assert.ok(candidate.knownLimitations.length >= 4);
  assert.match(candidate.digestScope, /packageDigest/);
  assert.match(candidate.digestScope, /candidate\.json/);
  assert.match(candidate.packageDigest, /^sha256:[a-f0-9]{64}$/);

  const packageManifest = JSON.parse(await readFile(
    result.packageDirectory + "/package.json",
    "utf8",
  ));
  assert.equal(packageManifest.private, true);
  assert.equal(packageManifest.version, version);
  assert.equal(packageManifest.license, undefined);

  const readme = await readFile(
    result.packageDirectory + "/README.md",
    "utf8",
  );
  assert.match(readme, /technical preview/i);
  assert.match(readme, /invited internal/i);
  assert.match(readme, /Install and upgrade/i);
  assert.match(readme, /Rollback and uninstall/i);
  assert.match(readme, /unavailable/i);
  assert.match(readme, /\.dshcard/i);
  assert.match(readme, /config import\/export/i);
  assert.match(readme, /trusted server-side projector/i);
  assert.match(readme, /not approved for\s+public release/i);

  const resultMetadata = JSON.parse(await readFile(
    result.outputDirectory + "/candidate-result.json",
    "utf8",
  ));
  assert.equal(resultMetadata.releaseChannel, candidate.releaseChannel);
  assert.equal(resultMetadata.publicRelease, false);
  assert.equal(resultMetadata.packageDigest, candidate.packageDigest);
  assert.equal(resultMetadata.archive.sha256, result.archiveSha256);
});

test("candidate package refuses to replace the repository", async () => {
  await assert.rejects(
    buildCandidatePackage({
      version: "0.1.0-rc.1-test",
      outputDirectory: process.cwd(),
      force: true,
    }),
    /outside the repository/,
  );
});

test("candidate package requires an explicit semantic version", async () => {
  await assert.rejects(
    buildCandidatePackage({}),
    /explicit version/,
  );
  await assert.rejects(
    buildCandidatePackage({ version: "latest" }),
    /exact semantic version/,
  );
});

test("candidate package CLI rejects a missing version", () => {
  const script = fileURLToPath(
    new URL("../../../scripts/build-candidate-package.mjs", import.meta.url),
  );
  const result = spawnSync(process.execPath, [script], {
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /--version=<exact-semver>/);
});
