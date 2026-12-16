export const ORDINARY_LIFE_PROFILE_REF = Object.freeze({
  id: "ordinary-life",
  version: "1.0.0",
});

export const ORDINARY_LIFE_GAME_MODE = Object.freeze({
  name: "ordinary-life",
  title: "Ordinary Life",
  version: 1,
});

export const ORDINARY_LIFE_INITIALIZATION = Object.freeze({
  contractId: "flyleaf.opening-config",
  contractVersion: 1,
});

export const ORDINARY_LIFE_ADAPTER_CONTRACT = Object.freeze({
  id: "flyleaf.runtime-adapter",
  version: 1,
});

export const ORDINARY_LIFE_MODULES = Object.freeze([
  "character-identity",
  "key-relationship",
  "living-situation",
]);

export const ORDINARY_LIFE_ENTITY_IDS = Object.freeze({
  player: "player-character",
  relationship: "key-relationship",
});

export const ORDINARY_LIFE_ACTION_KIND = "ordinary-life-action";
