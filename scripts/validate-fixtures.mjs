import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fixtureRoot = path.join(root, "fixtures");
const lockPaths = (await readdir(fixtureRoot, { withFileTypes: true }))
  .filter(entry => entry.isDirectory())
  .map(entry => path.join(fixtureRoot, entry.name, "source-lock.json"))
  .sort();

function fail(message) {
  throw new Error(message);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function listFixtureFiles(directory, base) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFixtureFiles(absolute, base));
    } else if (entry.isFile()) {
      const relative = path.relative(base, absolute).split(path.sep).join("/");
      if (
        relative !== "README.md"
        && relative !== "source-lock.json"
        && !relative.startsWith("tests/")
      ) {
        files.push(relative);
      }
    }
  }
  return files.sort();
}

for (const lockPath of lockPaths) {
  const fixtureDirectory = path.dirname(lockPath);
  const lock = JSON.parse(await readFile(lockPath, "utf8"));
  if (lock.schemaVersion !== 2) {
    fail("Fixture source lock schemaVersion must be 2: " + lockPath);
  }
  if (!/^[0-9a-f]{40}$/.test(lock.source?.commit ?? "")) {
    fail("Fixture source lock requires a full Git commit: " + lockPath);
  }
  if (lock.source?.repository !== "https://github.com/molia1911/DSHT-Program-Card-Issue") {
    fail("Fixture source lock repository is not the reviewed private source: " + lockPath);
  }
  if (lock.classification !== "test-only") {
    fail("Fixture source lock classification must be test-only: " + lockPath);
  }

  const expectedFiles = Object.keys(lock.files).sort();
  const actualFiles = await listFixtureFiles(fixtureDirectory, fixtureDirectory);
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    fail(
      "Fixture file set differs from source lock: " + lockPath + "\n"
      + "actual: " + actualFiles.join(", ") + "\n"
      + "expected: " + expectedFiles.join(", "),
    );
  }

  for (const filename of expectedFiles) {
    const entry = lock.files[filename];
    if (!entry
      || typeof entry !== "object"
      || !["verbatim", "path-adapted", "refactored", "fixture-authored"]
        .includes(entry.mode)
      || !/^[0-9a-f]{64}$/.test(entry.sha256 ?? "")
      || (entry.mode !== "fixture-authored"
        && (typeof entry.sourcePath !== "string"
          || !entry.sourcePath.trim()
          || path.isAbsolute(entry.sourcePath)
          || entry.sourcePath.startsWith("../")
          || /^[A-Za-z]:[\\/]/.test(entry.sourcePath)))) {
      fail("Fixture file lock entry is invalid: " + filename);
    }
    const bytes = await readFile(path.join(fixtureDirectory, filename));
    if (sha256(bytes) !== entry.sha256) {
      fail("Fixture asset checksum mismatch: " + filename);
    }
    if (filename.endsWith(".schema.json")) {
      const schema = JSON.parse(bytes.toString("utf8"));
      if (schema.$schema !== "https://json-schema.org/draft/2020-12/schema") {
        fail("Fixture schema must use Draft 2020-12: " + filename);
      }
      if (typeof schema.$id !== "string" || !schema.$id.startsWith("urn:flyleaf:")) {
        fail("Fixture schema requires a Flyleaf URN $id: " + filename);
      }
    }
  }

  console.log(
    "Fixture validation passed: "
    + expectedFiles.length
    + " locked test-only asset(s) in "
    + path.relative(root, fixtureDirectory),
  );
}
