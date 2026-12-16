import test from "node:test";
import assert from "node:assert/strict";

import { createPackageOwnedProfileCatalogLoader } from "../src/services/profile-catalog-loader.mjs";

function catalog() {
  return {
    schemaVersion: 1,
    catalogId: "flyleaf.profile-catalog",
    catalogVersion: "1.0.0",
    profiles: [{
      id: "life-simulation",
      version: "1.0.0",
      requiredModules: ["character-state", "world-state"],
      optionalModules: ["relationship"],
      initialization: { contractId: "flyleaf.opening-config", contractVersion: 1 },
    }],
  };
}

test("package loader returns independent copies of its validated Catalog snapshot", async () => {
  const source = catalog();
  const loadProfileCatalog = createPackageOwnedProfileCatalogLoader({ catalog: source });
  source.profiles[0].requiredModules.push("mutated-after-binding");

  const first = await loadProfileCatalog({ gameId: "game-1" });
  first.profiles[0].requiredModules.push("mutated-by-resolver");
  const second = await loadProfileCatalog({ gameId: "game-2" });

  assert.deepEqual(second, catalog());
  assert.notStrictEqual(first, second);
  assert.notStrictEqual(first.profiles, second.profiles);
});

test("package loader rejects invalid, duplicate, or semantically overlapping Profiles", () => {
  const duplicate = catalog();
  duplicate.profiles.push(structuredClone(duplicate.profiles[0]));
  assert.throws(
    () => createPackageOwnedProfileCatalogLoader({ catalog: duplicate }),
    error => error?.code === "PROFILE_CATALOG_INVALID",
  );

  const overlap = catalog();
  overlap.profiles[0].optionalModules.push("world-state");
  assert.throws(
    () => createPackageOwnedProfileCatalogLoader({ catalog: overlap }),
    error => error?.code === "PROFILE_CATALOG_INVALID",
  );
});

test("package loader honors cancellation before returning the Catalog", async () => {
  const loadProfileCatalog = createPackageOwnedProfileCatalogLoader({ catalog: catalog() });
  const controller = new AbortController();
  controller.abort(new Error("cancelled"));

  await assert.rejects(
    loadProfileCatalog({ signal: controller.signal }),
    /cancelled/,
  );
});
