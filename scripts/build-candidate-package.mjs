import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const productionRoot = path.join(root, "packages", "dsht-program-card");
const defaultVersion = "0.1.0-rc.1";
const semver = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function isWithin(directory, parent) {
  const relative = path.relative(parent, directory);
  return relative === ""
    || (relative !== ".."
      && !relative.startsWith(".." + path.sep)
      && !path.isAbsolute(relative));
}

function assertSafeOutputDirectory(directory) {
  if (directory === path.parse(directory).root
    || directory === os.homedir()
    || directory === os.tmpdir()
    || isWithin(directory, root)
    || isWithin(root, directory)) {
    throw new Error(
      "Candidate output must be a dedicated directory outside the repository",
    );
  }
}

async function directoryIsEmpty(directory) {
  try {
    const info = await stat(directory);
    if (!info.isDirectory()) return false;
    return (await readdir(directory)).length === 0;
  } catch (error) {
    if (error?.code === "ENOENT") return true;
    throw error;
  }
}

async function prepareOutputDirectory({ outputDirectory, force }) {
  if (!outputDirectory) {
    return mkdtemp(path.join(os.tmpdir(), "dsht-program-card-4e-"));
  }
  const resolved = path.resolve(outputDirectory);
  assertSafeOutputDirectory(resolved);
  if (!await directoryIsEmpty(resolved)) {
    if (!force) {
      throw new Error(
        "Candidate output must be absent or empty; pass force=true to replace it",
      );
    }
    await rm(resolved, { recursive: true, force: true });
  }
  await mkdir(resolved, { recursive: true });
  return resolved;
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
  return files.sort();
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

async function packageDigest(directory) {
  const hash = createHash("sha256");
  for (const file of await listFiles(directory)) {
    const relative = path.relative(directory, file).split(path.sep).join("/");
    hash.update(relative + "\0");
    hash.update(await readFile(file));
    hash.update("\0");
  }
  return hash.digest("hex");
}

function gitSourceState() {
  const commit = spawnSync("git", ["-C", root, "rev-parse", "HEAD"], {
    encoding: "utf8",
  });
  const status = spawnSync("git", ["-C", root, "status", "--porcelain"], {
    encoding: "utf8",
  });
  if (commit.status !== 0 || status.status !== 0) {
    throw new Error("Candidate build requires a readable Git worktree");
  }
  return {
    commit: commit.stdout.trim(),
    dirty: status.stdout.trim() !== "",
  };
}

function archivePackage({ packageDirectory, outputDirectory, version }) {
  const filename = "dsht-program-card-" + version + ".zip";
  const archive = path.join(outputDirectory, filename);
  const result = spawnSync("zip", ["-qr", archive, "."], {
    cwd: packageDirectory,
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) {
    throw new Error(
      "Unable to create candidate ZIP: "
      + (result.error?.message || result.stderr || "unknown error"),
    );
  }
  return archive;
}

export async function buildCandidatePackage({
  outputDirectory,
  force = false,
  version = defaultVersion,
} = {}) {
  if (typeof version !== "string" || !semver.test(version)) {
    throw new Error("Candidate version must be an exact semantic version");
  }
  const output = await prepareOutputDirectory({ outputDirectory, force });
  const packageDirectory = path.join(output, "package");
  const source = gitSourceState();
  const manifest = JSON.parse(
    await readFile(path.join(productionRoot, "package.json"), "utf8"),
  );
  const indexSource = await readFile(
    path.join(productionRoot, "index.mjs"),
    "utf8",
  );
  const clientSource = await readFile(
    path.join(productionRoot, "client.js"),
    "utf8",
  );
  if (!indexSource.includes("createDeclarativeOpeningPluginDefinition()")
    || !clientSource.includes("registerOpeningSetupGateClient")) {
    throw new Error("Production package root is not using the declarative opening runtime");
  }
  if (indexSource.includes("fixtures/")
    || clientSource.includes("fixtures/")
    || indexSource.includes("../../packages")
    || clientSource.includes("../../packages")) {
    throw new Error("Production entry still contains a workspace or fixture path");
  }

  await mkdir(packageDirectory, { recursive: true });
  await cp(path.join(productionRoot, "src"), path.join(packageDirectory, "src"), {
    recursive: true,
  });
  await writeFile(
    path.join(packageDirectory, "index.mjs"),
    indexSource,
    "utf8",
  );
  await writeFile(
    path.join(packageDirectory, "client.js"),
    clientSource,
    "utf8",
  );

  const packageManifest = {
    ...manifest,
    version,
    private: true,
    description: "DSHT Program Card technical preview package",
  };
  delete packageManifest.scripts;
  await writeFile(
    path.join(packageDirectory, "package.json"),
    JSON.stringify(packageManifest, null, 2) + "\n",
    "utf8",
  );
  await writeFile(
    path.join(packageDirectory, "README.md"),
    "# DSHT Program Card Technical Preview\n"
      + "\n"
      + "This package is generated for isolated first-stage acceptance.\n"
      + "It is private, contains no production Profile or test fixture, and is\n"
      + "not approved for public release.\n",
    "utf8",
  );

  const digest = await packageDigest(packageDirectory);
  const candidate = {
    schemaVersion: 1,
    purpose: "isolated-dsh-acceptance",
    classification: "technical-preview",
    publishable: false,
    packageIdentity: manifest.name,
    packageVersion: version,
    defaultRuntime: "declarative-opening",
    productionProfile: null,
    profilesIncluded: [],
    source,
    packageDigest: "sha256:" + digest,
    entrypoints: {
      server: "./index.mjs",
      client: "./client.js",
    },
  };
  await writeFile(
    path.join(packageDirectory, "candidate.json"),
    JSON.stringify(candidate, null, 2) + "\n",
    "utf8",
  );

  const archive = archivePackage({
    packageDirectory,
    outputDirectory: output,
    version,
  });
  const archiveHash = sha256(await readFile(archive));
  const checksums = {
    packageDirectory: "sha256:" + digest,
    archive: {
      file: path.basename(archive),
      sha256: archiveHash,
    },
  };
  await Promise.all([
    writeFile(
      path.join(packageDirectory, "SHA256SUMS"),
      archiveHash + "  " + path.basename(archive) + "\n",
      "utf8",
    ),
    writeFile(
      path.join(output, "candidate-result.json"),
      JSON.stringify({
        ...candidate,
        archive: checksums.archive,
      }, null, 2) + "\n",
      "utf8",
    ),
  ]);

  return {
    outputDirectory: output,
    packageDirectory,
    archive,
    packageName: manifest.name,
    packageVersion: version,
    classification: candidate.classification,
    packageDigest: checksums.packageDirectory,
    archiveSha256: archiveHash,
  };
}

function readArgument(name) {
  const prefix = "--" + name + "=";
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument ? argument.slice(prefix.length) : undefined;
}

if (process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildCandidatePackage({
    outputDirectory: readArgument("output"),
    force: process.argv.includes("--force"),
    version: readArgument("version") || defaultVersion,
  });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
