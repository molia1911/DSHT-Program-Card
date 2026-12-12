import test from "node:test";
import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";

import { build4EFixtures } from "../../../scripts/build-4e-fixtures.mjs";
import { OPENING_CORE_MODULE_CATALOG } from "../src/opening/module-catalog.mjs";
import { parseOpeningCardDeclaration } from "../src/opening/declaration.mjs";

test("4E fixtures provide two structurally different declarative cards", async (t) => {
  const result = await build4EFixtures();
  t.after(async () => {
    await rm(result.outputDirectory, { recursive: true, force: true });
  });

  assert.equal(result.cards.length, 2);
  const parsed = [];
  for (const filename of result.cards) {
    const card = JSON.parse(await readFile(filename, "utf8"));
    const marker = card?.data?.extensions?.dsh_qfguhq?.oqziXdls;
    assert.equal(marker, "dsht-program-card:opening");
    assert.equal(
      card?.data?.extensions?.dsh_tavern?.gameMode,
      "dsht-program-card:opening",
    );
    const declaration = parseOpeningCardDeclaration(
      card.data.extensions.dsht_program_card,
      { moduleCatalog: OPENING_CORE_MODULE_CATALOG },
    );
    assert.equal(declaration.profiles.length, 1);
    parsed.push(declaration.profiles[0]);
  }
  assert.notEqual(parsed[0].id, parsed[1].id);
  assert.notEqual(
    parsed[0].sourceSelection,
    parsed[1].sourceSelection,
  );
  assert.notDeepEqual(
    parsed[0].fields.map(field => field.key),
    parsed[1].fields.map(field => field.key),
  );
  assert.ok(parsed[0].fields.some(field =>
    field.key === "known_place"
    && field.when?.identity === "resident"));
});

test("4E fixture builder refuses to write into the repository", async () => {
  await assert.rejects(
    build4EFixtures({
      outputDirectory: process.cwd(),
      force: true,
    }),
    /outside the repository/,
  );
});
