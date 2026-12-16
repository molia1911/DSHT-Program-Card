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
const productionRoot = path.join(root, "packages", "flyleaf-workbench");
const semver = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const releaseChannel = "invited-internal-beta";
const verifiedHostCommit = "a540d1116a7e3f333fd3d194487e0d0fa66af0ab";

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
    return mkdtemp(path.join(os.tmpdir(), "flyleaf-workbench-4e-"));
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
  const filename = "flyleaf-workbench-" + version + ".zip";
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
  version,
} = {}) {
  if (typeof version !== "string" || !version.trim()) {
    throw new Error("Candidate build requires an explicit version");
  }
  if (!semver.test(version)) {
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
    description: "Flyleaf workbench technical preview package",
  };
  delete packageManifest.scripts;
  await writeFile(
    path.join(packageDirectory, "package.json"),
    JSON.stringify(packageManifest, null, 2) + "\n",
    "utf8",
  );
  await writeFile(
    path.join(packageDirectory, "README.md"),
    "# 扉页 / Flyleaf — Technical Preview (Invited Internal Beta)\n"
      + "\n"
      + "Version: `" + version + "`\n"
      + "\n"
      + "This package is generated for small, invited internal testing. It is private,\n"
      + "contains no production Profile or test fixture, and is not approved for\n"
      + "public release. License status is unresolved; do not redistribute.\n"
      + "\n"
      + "## Requirements\n"
      + "\n"
      + "- Node.js `>=24`\n"
      + "- DSH Tavern `3.7.0+` with the persistent `gameModeHandoff` readback fix\n"
      + "- Back up the existing plugin directory, plugin settings, and keep the\n"
      + "  previously verified ZIP or plugin backup available for rollback\n"
      + "\n"
      + "## Install and upgrade\n"
      + "\n"
      + "1. Record the current plugin version and read-only checksums of card files\n"
      + "   and plugin-data before changing the plugin.\n"
      + "2. Install or replace the plugin through DSH Tavern's plugin ZIP installer.\n"
      + "3. Restart DSH Tavern and verify the installed version, `.tavern-status.json`\n"
      + "   (`ok: true`), startup logs, and that card/plugin-data hashes are unchanged.\n"
      + "4. On upgrade, confirm existing Sessions and frozen Releases remain readable;\n"
      + "   a new Release affects only new Sessions.\n"
      + "\n"
      + "## Rollback and uninstall\n"
      + "\n"
      + "- Rollback requires a previously verified ZIP or plugin backup and confirmed\n"
      + "  old-data compatibility. Check 9E release compatibility before installing\n"
      + "  older code over plugin-data written by a newer version.\n"
      + "- To roll back, stop DSH Tavern, install the previous ZIP or restore the\n"
      + "  backed-up plugin directory, restart, and verify the version, status, and\n"
      + "  existing Session/Release readback. Do not edit plugin-data manually.\n"
      + "- Uninstall removes plugin registration; host cards and historical game data\n"
      + "  remain owned by the host. Do not delete card files as part of uninstall.\n"
      + "- The full runbook is in the project repository at\n"
      + "  `docs/guides/plugin-lifecycle.md`.\n"
      + "\n"
      + "## Boundaries\n"
      + "\n"
      + "- `scene-core` is a reference consumer, not a host or third-party engine.\n"
      + "- Third-party adapters are not verified; without an explicit adapter the\n"
      + "  target path stays `unavailable` and no Receipt is fabricated.\n"
      + "- Studio is a light authoring workspace; its Runtime preview is read-only and\n"
      + "  never creates a Session, calls a model, or proves target-engine execution.\n"
      + "- Flyleaf config import/export exchanges card-level Program Model drafts only;\n"
      + "  host games, branches, and complete save import/export remain owned by DSH Tavern.\n"
      + "- Terminal communications are rendered only from a trusted server-side projector;\n"
      + "  without one the read-only terminal stays undeclared.\n"
      + "- This package does not provide `.dshcard` export or import.\n",
    "utf8",
  );

  const digest = await packageDigest(packageDirectory);
  const candidate = {
    schemaVersion: 1,
    purpose: "isolated-dsh-acceptance",
    releaseChannel,
    classification: "technical-preview",
    publishable: false,
    publicRelease: false,
    licenseStatus: "unresolved",
    packageIdentity: manifest.name,
    packageVersion: version,
    defaultRuntime: "declarative-opening",
    productionProfile: null,
    profilesIncluded: [],
    requirements: {
      node: manifest.engines?.node ?? ">=24",
      host: "DSH Tavern 3.7.0+ with persistent gameModeHandoff readback",
      hostCapabilities: ["gameModeHandoff@1"],
    },
    compatibility: {
      ownRuntime: "scene-core-reference-consumer",
      hostGameModeHandoff: "verified-v1-test-only-target",
      verifiedHostCommit,
      thirdPartyAdapters: "not-verified",
    },
    knownLimitations: [
      "Small invited internal beta only; not a public release.",
      "Third-party card adapters are not integrated or verified; unavailable without an explicit adapter.",
      "No .dshcard export or import; internal Release artifacts only.",
      "The approved light full-screen Studio workspace is implemented; production assembly still keeps sandbox target selection unavailable until an explicit Adapter is registered.",
      "The terminal communication projection contract is implemented; this candidate does not bundle a third-party Adapter, so the terminal stays undeclared without an injected server-side projector.",
      "Flyleaf config import/export covers card-level Program Model drafts only; it does not create host games, clone Sessions, or replace host save import/export.",
      "Physical Release deletion and full ledger reconciliation remain pending.",
      "No approved LICENSE or public distribution policy.",
    ],
    digestScope: "packageDigest covers package payload files written before candidate.json; archive.sha256 covers the complete ZIP archive.",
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
  const version = readArgument("version");
  if (!version) {
    process.stderr.write(
      "Candidate build requires --version=<exact-semver>; no implicit default is allowed.\n",
    );
    process.exitCode = 1;
  } else {
    try {
      const result = await buildCandidatePackage({
        outputDirectory: readArgument("output"),
        force: process.argv.includes("--force"),
        version,
      });
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    } catch (error) {
      process.stderr.write(
        (error?.message || "Candidate build failed") + "\n",
      );
      process.exitCode = 1;
    }
  }
}
