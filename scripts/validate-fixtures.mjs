import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockPaths = [
  path.join(root, "fixtures", "ordinary-life", "source-lock.json"),
];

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
  const fixtureRoot = path.dirname(lockPath);
  const lock = JSON.parse(await readFile(lockPath, "utf8"));
  if (lock.schemaVersion !== 1) {
    fail("Fixture source lock schemaVersion must be 1: " + lockPath);
  }
  if (!/^[0-9a-f]{40}$/.test(lock.source?.commit ?? "")) {
    fail("Fixture source lock requires a full Git commit: " + lockPath);
  }
  if (lock.migrationMode !== "verbatim") {
    fail("Fixture schema migration mode must be verbatim: " + lockPath);
  }

  const expectedFiles = Object.keys(lock.files).sort();
  const actualFiles = await listFixtureFiles(fixtureRoot, fixtureRoot);
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    fail(
      "Fixture file set differs from source lock: " + lockPath + "\n"
      + "actual: " + actualFiles.join(", ") + "\n"
      + "expected: " + expectedFiles.join(", "),
    );
  }

  for (const filename of expectedFiles) {
    const bytes = await readFile(path.join(fixtureRoot, filename));
    if (sha256(bytes) !== lock.files[filename]) {
      fail("Fixture asset checksum mismatch: " + filename);
    }
    if (filename.endsWith(".schema.json")) {
      const schema = JSON.parse(bytes.toString("utf8"));
      if (schema.$schema !== "https://json-schema.org/draft/2020-12/schema") {
        fail("Fixture schema must use Draft 2020-12: " + filename);
      }
      if (typeof schema.$id !== "string" || !schema.$id.startsWith("urn:dsht:")) {
        fail("Fixture schema requires a DSHT URN $id: " + filename);
      }
    }
  }

  console.log(
    "Fixture validation passed: "
    + expectedFiles.length
    + " locked test-only asset(s) in "
    + path.relative(root, fixtureRoot),
  );
}
