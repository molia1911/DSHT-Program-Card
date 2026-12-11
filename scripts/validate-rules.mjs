import { createHash } from "node:crypto";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockPath = path.join(root, "rules.lock.json");
const ruleSource = JSON.parse(await readFile(lockPath, "utf8"));

function fail(message) {
  throw new Error(message);
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function listFiles(directory, base = directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(absolute, base));
    } else if (entry.isFile()) {
      files.push(path.relative(base, absolute).split(path.sep).join("/"));
    }
  }
  return files.sort();
}

async function validateSnapshot() {
  if (ruleSource.schemaVersion !== 1) {
    fail("rules.lock.json schemaVersion must be 1");
  }
  if (ruleSource.source.tag !== "v1.0.0") {
    fail("rules.lock.json must pin codex-rules v1.0.0");
  }
  if (!/^[0-9a-f]{40}$/.test(ruleSource.source.commit)) {
    fail("rules.lock.json source.commit must be a full Git SHA");
  }

  const snapshot = path.join(root, ruleSource.snapshot);
  const actualFiles = await listFiles(snapshot);
  const expectedFiles = Object.keys(ruleSource.files).sort();
  if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
    fail(
      "Rule snapshot file set differs from rules.lock.json\n"
      + "actual: " + actualFiles.join(", ") + "\n"
      + "expected: " + expectedFiles.join(", "),
    );
  }

  for (const relative of expectedFiles) {
    const content = await readFile(path.join(snapshot, relative));
    const actual = sha256(content);
    if (actual !== ruleSource.files[relative]) {
      fail("Rule snapshot checksum mismatch: " + relative);
    }
  }
}

async function validateProjectRules() {
  const agents = await readFile(path.join(root, "AGENTS.md"), "utf8");
  for (const required of [
    "codex-rules@v1.0.0",
    "docs/codex-rules/v1.0.0/",
    "npm test",
    "fixtures",
    "生产包",
  ]) {
    if (!agents.includes(required)) {
      fail("Root AGENTS.md is missing required rule fragment: " + required);
    }
  }
}

async function listProjectTextFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if ([".git", "node_modules", ruleSource.snapshot].includes(entry.name)) continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listProjectTextFiles(absolute));
    } else if (entry.isFile() && /\.(md|json|mjs|js|yml|yaml|py)$/.test(entry.name)) {
      files.push(absolute);
    }
  }
  return files;
}

async function validateSensitiveText() {
  const patterns = [
    /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
    /\bsk-[A-Za-z0-9]{20,}\b/,
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\{\{SECRET_[A-Za-z0-9_]+\}\}/,
  ];
  for (const absolute of await listProjectTextFiles(root)) {
    const content = await readFile(absolute, "utf8");
    for (const pattern of patterns) {
      if (pattern.test(content)) {
        fail("Potential secret found in " + path.relative(root, absolute));
      }
    }
  }
}

async function validateMarkdownLinks() {
  const markdownFiles = (await listProjectTextFiles(root))
    .filter(file => file.endsWith(".md"));
  for (const absolute of markdownFiles) {
    const source = await readFile(absolute, "utf8");
    const text = source
      .replace(/```[\s\S]*?```/g, "")
      .replace(/`[^`]*`/g, "");
    for (const match of text.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g)) {
      let target = match[1].trim();
      if (target.startsWith("<") && target.endsWith(">")) {
        target = target.slice(1, -1);
      }
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(target) || target.startsWith("#")) {
        continue;
      }
      const pathPart = decodeURI(target.split("#", 1)[0].split("?", 1)[0]);
      if (!pathPart) continue;
      const destination = path.resolve(path.dirname(absolute), pathPart);
      try {
        await access(destination);
      } catch {
        fail(
          "Broken local Markdown link in "
          + path.relative(root, absolute)
          + ": "
          + target,
        );
      }
    }
  }
}

await validateSnapshot();
await validateProjectRules();
await validateSensitiveText();
await validateMarkdownLinks();

console.log(
  "Rules validation passed: "
  + Object.keys(ruleSource.files).length
  + " vendored files at "
  + ruleSource.source.tag,
);
