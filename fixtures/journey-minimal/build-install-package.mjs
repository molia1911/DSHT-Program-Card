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

import {
  buildOpeningSessionBrowserClient,
} from "../../packages/dsht-program-card/build-client.mjs";
import {
  DSHT_PROGRAM_CARD_PACKAGE_NAME,
} from "../../packages/dsht-program-card/src/package-identity.mjs";
import {
  FIXTURE_GAME_MODE_NAME,
  FIXTURE_PROVIDER_KEY,
  JOURNEY_MINIMAL_PROFILE_REF,
} from "./index.mjs";

const PACKAGE_ROOT = new URL("../../packages/dsht-program-card/", import.meta.url);
const FIXTURE_ROOT = new URL("./", import.meta.url);
const REPOSITORY_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TEST_PACKAGE_VERSION = "0.0.0-test.1";
const ACCEPTANCE_CARD_FILENAME = "acceptance-card.json";
const PRODUCTION_IMPORT_PREFIX = "../../packages/dsht-program-card/";

const RUNTIME_FILES = Object.freeze([
  "journey-minimal-profile.mjs",
  "journey-narrative-context.mjs",
]);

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
    || isWithin(directory, REPOSITORY_ROOT)
    || isWithin(REPOSITORY_ROOT, directory)) {
    throw new Error(
      "Acceptance output must be a dedicated directory outside the repository",
    );
  }
}

async function prepareOutputDirectory({
  outputDirectory,
  force,
}) {
  if (!outputDirectory) {
    return mkdtemp(path.join(os.tmpdir(), "dsht-program-card-3a-"));
  }
  const resolved = path.resolve(outputDirectory);
  assertSafeOutputDirectory(resolved);
  const empty = await directoryIsEmpty(resolved);
  if (!empty) {
    if (!force) {
      throw new Error(
        "Acceptance output must be absent or empty; pass force=true to replace it",
      );
    }
    await rm(resolved, { recursive: true, force: true });
  }
  await mkdir(resolved, { recursive: true });
  return resolved;
}

async function createPackageIndex() {
  const source = await readFile(new URL("./index.mjs", FIXTURE_ROOT), "utf8");
  const productionImport =
    'from "../../packages/dsht-program-card/src/production-plugin.mjs"';
  const identityImport =
    'from "../../packages/dsht-program-card/src/package-identity.mjs"';
  if (!source.includes(productionImport) || !source.includes(identityImport)) {
    throw new Error("Journey fixture imports changed; update the acceptance packager");
  }
  return source
    .replace(productionImport, 'from "./src/production-plugin.mjs"')
    .replace(identityImport, 'from "./src/package-identity.mjs"');
}

async function createRuntimeFile(filename) {
  const source = await readFile(new URL(filename, FIXTURE_ROOT), "utf8");
  const rewritten = source.replaceAll(PRODUCTION_IMPORT_PREFIX, "./");
  if (rewritten.includes(PRODUCTION_IMPORT_PREFIX)) {
    throw new Error(
      "Runtime file still references the workspace production package: " + filename,
    );
  }
  return rewritten;
}

async function createBrowserClient() {
  const profileViewSource = await readFile(
    new URL("./journey-minimal-profile-view.mjs", FIXTURE_ROOT),
    "utf8",
  );
  return buildOpeningSessionBrowserClient({
    gameModeName: FIXTURE_GAME_MODE_NAME,
    moduleId: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    openingSetupEnabled: true,
    packageRoot: PACKAGE_ROOT,
    additionalClientSources: [profileViewSource],
    renderDraftWorkspaceName: "renderTestProfileDraftWorkspace",
    renderPlayableViewName: "renderTestProfilePlayableView",
  });
}

async function createAcceptanceCard() {
  const declaration = JSON.parse(await readFile(
    new URL("./card-declaration.json", FIXTURE_ROOT),
    "utf8",
  ));
  return {
    spec: "chara_card_v3",
    spec_version: "3.0",
    data: {
      name: "DSHT Acceptance Fixture Card",
      description:
        "Synthetic test-only card for the isolated DSHT acceptance flow.",
      personality:
        "Calm, observant, and concise. This is fixture text, not a real card.",
      scenario:
        "A quiet acceptance room where each state change can be inspected.",
      first_mes:
        "The acceptance room is quiet. The fixture card is ready for a first turn.",
      mes_example: "",
      creator_notes:
        "Generated for test-only DSHT acceptance. It contains no real card or worldbook text.",
      system_prompt: "",
      post_history_instructions: "",
      tags: [
        "dsht-acceptance",
        "fixture",
      ],
      creator: "DSHT Program Card",
      character_version: "1.0.0-test",
      alternate_greetings: [
        "An alternate fixture opening begins beside the same quiet room.",
      ],
      character_book: {
        name: "DSHT Acceptance Fixture Worldbook",
        entries: [
          {
            comment: "Fixture Rules",
            content: "Fixture rule: preserve the quiet acceptance-room state.",
            enabled: true,
          },
          {
            comment: "Fixture Companion",
            content: "Fixture companion: answer briefly and remain observant.",
            enabled: true,
          },
          {
            comment: "Fixture Story State",
            content: "Fixture state: no real story has started yet.",
            enabled: true,
          },
        ],
      },
      extensions: declaration.data.extensions,
    },
  };
}

function packageManifest() {
  return {
    name: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    version: TEST_PACKAGE_VERSION,
    private: true,
    type: "module",
    description: "Test-only DSHT Program Card acceptance package for 3A",
    files: [
      "index.mjs",
      "client.js",
      "src/",
      ...RUNTIME_FILES,
      "card-declaration.json",
      ACCEPTANCE_CARD_FILENAME,
      "acceptance.json",
    ],
    exports: {
      ".": "./index.mjs",
      "./client": "./client.js",
      "./package.json": "./package.json",
    },
    dsh: {
      compatibility: {
        tavernApiVersion: 8,
      },
      client: {
        platform: "web",
        inject: [
          "dsh-tavern-plugin",
        ],
      },
    },
    engines: {
      node: ">=24",
    },
  };
}

export async function buildJourneyAcceptancePackage({
  outputDirectory,
  force = false,
} = {}) {
  const output = await prepareOutputDirectory({ outputDirectory, force });
  const productionRoot = fileURLToPath(PACKAGE_ROOT);
  const fixtureRoot = fileURLToPath(FIXTURE_ROOT);

  await cp(
    path.join(productionRoot, "src"),
    path.join(output, "src"),
    { recursive: true },
  );

  const indexSource = await createPackageIndex();
  const clientSource = await createBrowserClient();
  const runtimeSources = await Promise.all(
    RUNTIME_FILES.map(async filename => ({
      filename,
      source: await createRuntimeFile(filename),
    })),
  );
  const acceptanceCard = await createAcceptanceCard();
  const declarationSource = await readFile(
    path.join(fixtureRoot, "card-declaration.json"),
    "utf8",
  );
  await Promise.all([
    writeFile(path.join(output, "index.mjs"), indexSource, "utf8"),
    writeFile(path.join(output, "client.js"), clientSource, "utf8"),
    ...runtimeSources.map(({ filename, source }) =>
      writeFile(path.join(output, filename), source, "utf8")),
    writeFile(
      path.join(output, "card-declaration.json"),
      declarationSource,
      "utf8",
    ),
    writeFile(
      path.join(output, ACCEPTANCE_CARD_FILENAME),
      JSON.stringify(acceptanceCard, null, 2) + "\n",
      "utf8",
    ),
    writeFile(
      path.join(output, "package.json"),
      JSON.stringify(packageManifest(), null, 2) + "\n",
      "utf8",
    ),
    writeFile(
      path.join(output, "acceptance.json"),
      JSON.stringify({
        schemaVersion: 1,
        purpose: "isolated-dsh-acceptance",
        classification: "test-only",
        packageIdentity: DSHT_PROGRAM_CARD_PACKAGE_NAME,
        gameModeName: FIXTURE_GAME_MODE_NAME,
        providerKey: FIXTURE_PROVIDER_KEY,
        cardFile: ACCEPTANCE_CARD_FILENAME,
        declarationFile: "card-declaration.json",
        profiles: [JOURNEY_MINIMAL_PROFILE_REF],
        source: {
          production: "packages/dsht-program-card",
          fixture: "fixtures/journey-minimal",
        },
      }, null, 2) + "\n",
      "utf8",
    ),
    writeFile(
      path.join(output, "README.md"),
      "# DSHT Program Card Acceptance Package\n"
        + "\n"
        + "This package is generated for isolated DSH acceptance only.\n"
        + "It is not a production release and must not be published.\n"
        + "\n"
        + "Use `" + ACCEPTANCE_CARD_FILENAME
        + "` as the synthetic target card for the isolated flow.\n",
      "utf8",
    ),
  ]);

  return {
    outputDirectory: output,
    packageName: DSHT_PROGRAM_CARD_PACKAGE_NAME,
    packageVersion: TEST_PACKAGE_VERSION,
    providerKey: FIXTURE_PROVIDER_KEY,
    gameModeName: FIXTURE_GAME_MODE_NAME,
  };
}

function readArgument(name) {
  const prefix = "--" + name + "=";
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument ? argument.slice(prefix.length) : undefined;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const output = await buildJourneyAcceptancePackage({
    outputDirectory: readArgument("output"),
    force: process.argv.includes("--force"),
  });
  process.stdout.write(JSON.stringify(output, null, 2) + "\n");
}
