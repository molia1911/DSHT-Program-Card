import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaDirectory = path.join(root, "schemas");
const lock = JSON.parse(
  await readFile(path.join(schemaDirectory, "source-lock.json"), "utf8"),
);

function fail(message) {
  throw new Error(message);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function pointerValue(document, pointer) {
  const parts = pointer.slice(2).split("/").map(part =>
    part.replace(/~1/g, "/").replace(/~0/g, "~"));
  let current = document;
  for (const part of parts) {
    if (!current || typeof current !== "object" || !Object.hasOwn(current, part)) {
      return undefined;
    }
    current = current[part];
  }
  return current;
}

function collectReferences(value, references = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectReferences(item, references);
  } else if (value && typeof value === "object") {
    if (typeof value.$ref === "string") references.push(value.$ref);
    for (const item of Object.values(value)) {
      collectReferences(item, references);
    }
  }
  return references;
}

const migratedFiles = Object.keys(lock.files);
const authoredFiles = Object.keys(lock.authoredFiles ?? {});
const expectedFiles = [...migratedFiles, ...authoredFiles].sort();
if (new Set(expectedFiles).size !== expectedFiles.length) {
  fail("source-lock.json lists a schema more than once");
}
const actualFiles = (await readdir(schemaDirectory))
  .filter(name => name.endsWith(".schema.json"))
  .sort();
if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
  fail(
    "Production schema file set differs from source-lock.json\n"
    + "actual: " + actualFiles.join(", ") + "\n"
    + "expected: " + expectedFiles.join(", "),
  );
}

const identifiers = new Set();
for (const filename of expectedFiles) {
  const absolute = path.join(schemaDirectory, filename);
  const bytes = await readFile(absolute);
  const expectedDigest = lock.files[filename] ?? lock.authoredFiles?.[filename];
  if (sha256(bytes) !== expectedDigest) {
    fail("Schema checksum mismatch: " + filename);
  }

  let schema;
  try {
    schema = JSON.parse(bytes.toString("utf8"));
  } catch {
    fail("Schema is not valid JSON: " + filename);
  }
  if (schema.$schema !== "https://json-schema.org/draft/2020-12/schema") {
    fail("Schema must use JSON Schema Draft 2020-12: " + filename);
  }
  if (typeof schema.$id !== "string" || !schema.$id.startsWith("urn:flyleaf:")) {
    fail("Schema requires a Flyleaf URN $id: " + filename);
  }
  if (identifiers.has(schema.$id)) {
    fail("Duplicate schema $id: " + schema.$id);
  }
  identifiers.add(schema.$id);
  if (typeof schema.title !== "string" || !schema.title.trim()) {
    fail("Schema requires a title: " + filename);
  }
  if (schema.type !== "object") {
    fail("Top-level schema must describe an object: " + filename);
  }

  for (const reference of collectReferences(schema)) {
    if (!reference.startsWith("#/")) {
      fail("Only local JSON Pointer references are allowed: " + filename + " " + reference);
    }
    if (pointerValue(schema, reference) === undefined) {
      fail("Unresolved local JSON Pointer reference: " + filename + " " + reference);
    }
  }
}

console.log(
  "Schema validation passed: " + expectedFiles.length + " production schemas",
);
