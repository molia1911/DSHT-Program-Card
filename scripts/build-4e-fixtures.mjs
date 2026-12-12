import {
  mkdir,
  mkdtemp,
  readdir,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function declarationA() {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "dsht.opening-consumer", version: 1 },
      profiles: [{
        id: "arrival",
        version: "1.0.0",
        title: "抵达方式",
        intro: "决定身份、关系与起点。",
        sourceSelection: "optional",
        modules: {
          required: ["world-state"],
          optional: ["relationship"],
        },
        fields: [
          {
            key: "player_name",
            type: "name",
            label: "称呼",
            required: true,
          },
          {
            key: "identity",
            type: "choice",
            label: "身份",
            options: [
              { value: "traveler", label: "旅人" },
              { value: "resident", label: "本地人" },
            ],
          },
          {
            key: "relationship",
            type: "choice",
            label: "关系",
            options: [
              { value: "new", label: "初次相遇" },
              { value: "known", label: "早已认识" },
            ],
            binding: {
              target: "module",
              module: "relationship",
              path: "standing",
            },
          },
          {
            key: "location",
            type: "text",
            label: "地点",
            binding: {
              target: "module",
              module: "world-state",
              path: "location",
            },
          },
          {
            key: "known_place",
            type: "text",
            label: "熟识地点",
            when: { identity: "resident" },
            binding: {
              target: "module",
              module: "relationship",
              path: "note",
            },
          },
        ],
      }],
    },
  };
}

function declarationB() {
  return {
    schemaVersion: 2,
    kind: "program-driven-card",
    opening: {
      consumer: { id: "dsht.opening-consumer", version: 1 },
      profiles: [{
        id: "expedition",
        version: "1.0.0",
        title: "出发准备",
        intro: "决定路线、资源与同行方式。",
        sourceSelection: "required",
        modules: {
          required: ["route"],
          optional: ["resources"],
        },
        fields: [
          {
            key: "path",
            type: "choice",
            label: "路线",
            required: true,
            options: [
              { value: "north", label: "北线" },
              { value: "south", label: "南线" },
            ],
            binding: {
              target: "module",
              module: "route",
              path: "path",
            },
          },
          {
            key: "loadout",
            type: "multi",
            label: "补给",
            options: [
              { value: "food", label: "食物" },
              { value: "rope", label: "绳索" },
              { value: "lamp", label: "灯具" },
            ],
            binding: {
              target: "module",
              module: "resources",
              path: "loadout",
            },
          },
          {
            key: "reserve",
            type: "slider",
            label: "储备",
            min: 0,
            max: 10,
            step: 1,
            default: 3,
            binding: {
              target: "module",
              module: "resources",
              path: "reserve",
            },
          },
        ],
      }],
    },
  };
}

function syntheticCard({
  name,
  description,
  firstMessage,
  declaration,
  worldbook,
}) {
  return {
    spec: "chara_card_v3",
    spec_version: "3.0",
    data: {
      name,
      description,
      personality: "Synthetic acceptance-only character.",
      scenario: "A generated acceptance room with no real user content.",
      first_mes: firstMessage,
      mes_example: "",
      creator_notes:
        "Generated only for DSHT Program Card 4E acceptance. No real card text.",
      system_prompt: "",
      post_history_instructions: "",
      tags: ["dsht-4e", "synthetic", "technical-preview"],
      creator: "DSHT Program Card",
      character_version: "1.0.0-test",
      alternate_greetings: [],
      character_book: {
        name: name + " Worldbook",
        entries: worldbook.map((entry, index) => ({
          id: index,
          comment: entry.title,
          content: entry.content,
          enabled: true,
          keys: entry.keys,
          secondary_keys: [],
        })),
      },
      extensions: {
        dsh_tavern: { gameMode: "dsht-program-card:opening" },
        dsh_qfguhq: { oqziXdls: "dsht-program-card:opening" },
        dsht_program_card: declaration,
      },
    },
  };
}

function cards() {
  return {
    "card-a.json": syntheticCard({
      name: "4E Card A - Arrival",
      description: "Synthetic identity and relationship acceptance card.",
      firstMessage: "A generated arrival scene begins.",
      declaration: declarationA(),
      worldbook: [{
        title: "Arrival Place",
        content: "The synthetic arrival place is quiet and ready.",
        keys: ["arrival"],
      }],
    }),
    "card-b.json": syntheticCard({
      name: "4E Card B - Expedition",
      description: "Synthetic route, resource, and material acceptance card.",
      firstMessage: "A generated expedition briefing begins.",
      declaration: declarationB(),
      worldbook: [{
        title: "North Route",
        content: "The synthetic north route is open.",
        keys: ["north"],
      }, {
        title: "South Route",
        content: "The synthetic south route is closed.",
        keys: ["south"],
      }],
    }),
  };
}

function isWithin(directory, parent) {
  const relative = path.relative(parent, directory);
  return relative === ""
    || (relative !== ".."
      && !relative.startsWith(".." + path.sep)
      && !path.isAbsolute(relative));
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
    return mkdtemp(path.join(os.tmpdir(), "dsht-program-card-4e-cards-"));
  }
  const resolved = path.resolve(outputDirectory);
  if (resolved === path.parse(resolved).root
    || resolved === os.homedir()
    || resolved === os.tmpdir()
    || isWithin(resolved, root)
    || isWithin(root, resolved)) {
    throw new Error(
      "4E fixture output must be a dedicated directory outside the repository",
    );
  }
  if (!await directoryIsEmpty(resolved)) {
    if (!force) {
      throw new Error(
        "4E fixture output must be absent or empty; pass force=true to replace it",
      );
    }
    await rm(resolved, { recursive: true, force: true });
  }
  await mkdir(resolved, { recursive: true });
  return resolved;
}

export async function build4EFixtures({
  outputDirectory,
  force = false,
} = {}) {
  const output = await prepareOutputDirectory({ outputDirectory, force });
  const generated = cards();
  for (const [filename, card] of Object.entries(generated)) {
    await writeFile(
      path.join(output, filename),
      JSON.stringify(card, null, 2) + "\n",
      "utf8",
    );
  }
  await writeFile(
    path.join(output, "fixtures.json"),
    JSON.stringify({
      schemaVersion: 1,
      classification: "synthetic-test-only",
      cards: Object.keys(generated),
      cardA: "card-a.json",
      cardB: "card-b.json",
      containsRealContent: false,
    }, null, 2) + "\n",
    "utf8",
  );
  return {
    outputDirectory: output,
    cards: Object.keys(generated).map(filename => path.join(output, filename)),
  };
}

function readArgument(name) {
  const prefix = "--" + name + "=";
  const argument = process.argv.find(value => value.startsWith(prefix));
  return argument ? argument.slice(prefix.length) : undefined;
}

if (process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await build4EFixtures({
    outputDirectory: readArgument("output"),
    force: process.argv.includes("--force"),
  });
  process.stdout.write(JSON.stringify(result, null, 2) + "\n");
}
