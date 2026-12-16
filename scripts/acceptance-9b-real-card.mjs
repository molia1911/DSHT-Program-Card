import { readFile } from "node:fs/promises";
import path from "node:path";

import { createOpeningAnalysisService } from "../packages/flyleaf-workbench/src/services/opening-analysis.mjs";
import { createProgramStudioService } from "../packages/flyleaf-workbench/src/services/program-studio.mjs";
import { createProgramStudioRepository } from "../packages/flyleaf-workbench/src/storage/program-studio-repository.mjs";

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  const prefixed = process.argv.find(value => value.startsWith(name + "="));
  return prefixed ? prefixed.slice(name.length + 1) : null;
}

const cardPath = argumentValue("--card")
  || process.env.FLYLEAF_REAL_CARD
  || null;
if (!cardPath) {
  console.error("Usage: node scripts/acceptance-9b-real-card.mjs --card=/path/to/card.json");
  process.exit(2);
}

const absolute = path.resolve(cardPath);
const bytes = await readFile(absolute);
const raw = JSON.parse(bytes.toString("utf8"));
const data = raw?.raw?.data ?? raw?.data ?? raw;
const cardName = typeof data?.name === "string" ? data.name : path.basename(absolute);
const entries = Array.isArray(data?.character_book?.entries)
  ? data.character_book.entries
  : [];
const cardId = "cards/acceptance-" + Buffer.from(absolute).toString("hex").slice(-16);
let pluginData = null;

const tavern = {
  async getGameCardId() {
    return cardId;
  },
  async cardRevision() {
    return 1;
  },
  async readCardRaw() {
    return structuredClone(raw);
  },
  async listWorldbooks() {
    return entries.length
      ? [{
          kind: "card",
          cardPath: cardId,
          name: cardName + " 内嵌世界书",
          entryCount: entries.length,
          enabledCount: entries.filter(entry => entry.enabled !== false).length,
          updatedAt: 1,
        }]
      : [];
  },
  async readWorldbook() {
    return {
      source: { kind: "card", cardPath: cardId },
      name: cardName + " 内嵌世界书",
      revision: 1,
      entries: structuredClone(entries),
    };
  },
  async readPluginData() {
    return pluginData === null ? null : structuredClone(pluginData);
  },
  async updatePluginData(update) {
    pluginData = update(pluginData === null ? null : structuredClone(pluginData));
    return pluginData;
  },
};

const analysisService = createOpeningAnalysisService({ tavern });
const repository = createProgramStudioRepository({ tavern });
const studio = createProgramStudioService({
  tavern,
  analysisService,
  repository,
  now: () => 1700000000000,
});

const generated = await studio.generateModel({ cardId });
const model = generated.record.model;
const built = await studio.buildModel({
  cardId,
  expectedRevision: generated.record.revision,
});
let published = null;
if (built.build.status === "succeeded") {
  published = await studio.publishRelease({
    cardId,
    expectedRevision: built.studio.record.revision,
    buildId: built.build.buildId,
  });
}
const storedBytes = pluginData === null
  ? 0
  : Buffer.byteLength(JSON.stringify(pluginData), "utf8");
const summary = {
  schemaVersion: 1,
  card: {
    name: cardName,
    fileBytes: bytes.byteLength,
    embeddedWorldbookEntries: entries.length,
  },
  analysis: {
    sourceDigest: model.sourceSetRef.sourceDigest,
    modelRevision: model.modelRevision,
    modelDigest: model.modelDigest,
    fields: {
      displayName: Boolean(model.model.protagonist.displayName),
      identity: Boolean(model.model.protagonist.identity),
      location: Boolean(model.model.scene.location),
      time: Boolean(model.model.scene.time),
      situationLength: model.model.scene.situation.length,
      castCount: model.model.cast.length,
      relationshipCount: model.model.relationships.length,
    },
  },
  build: {
    status: built.build.status,
    buildDigest: built.build.buildDigest ?? null,
    diagnostics: built.build.diagnostics.reduce((counts, diagnostic) => {
      counts[diagnostic.severity] = (counts[diagnostic.severity] ?? 0) + 1;
      return counts;
    }, {}),
    errorCodes: built.build.errorCodes ?? [],
  },
  release: published
    ? {
        releaseId: published.release.releaseId,
        releaseVersion: published.release.releaseVersion,
        releaseDigest: published.release.releaseDigest,
        bindingStatus: published.studio.record.binding.status,
        artifactCount: published.release.payload.artifacts.length,
      }
    : null,
  storage: {
    pluginDataBytes: storedBytes,
    storesFullCard: storedBytes > bytes.byteLength,
  },
};

console.log(JSON.stringify(summary, null, 2));
if (built.build.status !== "succeeded" || !published) {
  process.exitCode = 1;
}
