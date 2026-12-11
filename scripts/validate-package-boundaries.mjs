import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const packageRoot = path.join(root, "packages", "dsht-program-card");
const manifest = JSON.parse(
  await readFile(path.join(packageRoot, "package.json"), "utf8"),
);
const lock = JSON.parse(
  await readFile(path.join(packageRoot, "source-lock.json"), "utf8"),
);

function fail(message) {
  throw new Error(message);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(absolute));
    } else if (entry.isFile()) {
      files.push(absolute);
    }
  }
  return files;
}

if (manifest.name !== "dsht-program-card") {
  fail("Production package identity must be dsht-program-card");
}
if (manifest.private !== true) {
  fail("Production package must remain private until release approval");
}
if (!/^[0-9a-f]{40}$/.test(lock.source?.commit ?? "")) {
  fail("Production package source lock requires a full Git commit");
}

const sourceDirectory = path.join(packageRoot, "src");
const sourceFiles = (await listFiles(sourceDirectory))
  .filter(file => /\.(?:mjs|js)$/.test(file));
const relativeSourceFiles = sourceFiles
  .map(file => path.relative(packageRoot, file).split(path.sep).join("/"))
  .sort();
const lockedFiles = Object.keys(lock.files).sort();
if (JSON.stringify(relativeSourceFiles) !== JSON.stringify(lockedFiles)) {
  fail(
    "Production source file set differs from source-lock.json\n"
    + "actual: " + relativeSourceFiles.join(", ") + "\n"
    + "expected: " + lockedFiles.join(", "),
  );
}

for (const absolute of sourceFiles) {
  const content = await readFile(absolute, "utf8");
  const relative = path.relative(packageRoot, absolute).split(path.sep).join("/");
  if (sha256(content) !== lock.files[relative]) {
    fail("Production source checksum mismatch: " + relative);
  }
  for (const forbidden of [
    "fixtures/",
    "test-plugin",
    "ordinary-life",
    "journey-minimal",
    "dsht-program-card-v3",
  ]) {
    if (content.includes(forbidden)) {
      fail(
        "Production source references forbidden boundary "
        + forbidden
        + ": "
        + path.relative(root, absolute),
      );
    }
  }
}

console.log(
  "Package boundary validation passed: "
  + sourceFiles.length
  + " locked production source files",
);
