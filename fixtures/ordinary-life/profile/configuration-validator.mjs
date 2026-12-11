import {
  ORDINARY_LIFE_ENTITY_IDS,
  ORDINARY_LIFE_MODULES,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasExactKeys(value, keys) {
  return isPlainObject(value)
    && Object.keys(value).length === keys.length
    && keys.every(key => Object.hasOwn(value, key));
}

function text(value, max = 120) {
  return typeof value === "string"
    && value.trim().length > 0
    && value.length <= max;
}

function integer(value, minimum, maximum) {
  return Number.isSafeInteger(value)
    && value >= minimum
    && value <= maximum;
}

function entityById(configuration, localId) {
  return configuration.entities.instantiate.find(entity => entity.localId === localId);
}

/**
 * Validates only the ordinary-life business payload. Generic envelope,
 * Digest, source, Profile and module eligibility checks remain owned by the
 * existing Resolved Configuration Resolver.
 */
export function validateOrdinaryLifeConfiguration({
  profileDefinition,
  configuration,
} = {}) {
  const errors = new Set();
  const add = code => errors.add(code);

  if (!isPlainObject(profileDefinition)
    || profileDefinition.id !== ORDINARY_LIFE_PROFILE_REF.id
    || profileDefinition.version !== ORDINARY_LIFE_PROFILE_REF.version
    || !isPlainObject(configuration)
    || configuration.profile?.id !== ORDINARY_LIFE_PROFILE_REF.id
    || configuration.profile?.version !== ORDINARY_LIFE_PROFILE_REF.version) {
    return ["ORDINARY_LIFE_PROFILE_MISMATCH"];
  }

  const modules = configuration.modules;
  if (!isPlainObject(modules)
    || !Array.isArray(modules.enabled)
    || modules.enabled.length !== ORDINARY_LIFE_MODULES.length
    || modules.enabled.some((moduleId, index) =>
      moduleId !== ORDINARY_LIFE_MODULES[index])
    || !isPlainObject(modules.data)
    || Object.keys(modules.data).length !== ORDINARY_LIFE_MODULES.length
    || ORDINARY_LIFE_MODULES.some(moduleId => !isPlainObject(modules.data[moduleId]))) {
    add("ORDINARY_LIFE_MODULE_SET_INVALID");
    return [...errors].sort();
  }

  const character = modules.data["character-identity"];
  if (!hasExactKeys(character, ["displayName", "occupation"])
    || !text(character.displayName, 80)
    || !text(character.occupation, 80)) {
    add("ORDINARY_LIFE_CHARACTER_IDENTITY_INVALID");
  }

  const living = modules.data["living-situation"];
  if (!hasExactKeys(living, [
    "home",
    "startingMoney",
    "startingEnergy",
    "dailyWage",
    "dailyCost",
  ])
    || !text(living.home)
    || !integer(living.startingMoney, 0, 1_000_000)
    || !integer(living.startingEnergy, 1, 10)
    || !integer(living.dailyWage, 1, 100_000)
    || !integer(living.dailyCost, 0, 100_000)) {
    add("ORDINARY_LIFE_LIVING_SITUATION_INVALID");
  }

  const relationship = modules.data["key-relationship"];
  if (!hasExactKeys(relationship, [
    "displayName",
    "relationship",
    "initialCloseness",
    "initialStrain",
  ])
    || !text(relationship.displayName, 80)
    || !text(relationship.relationship, 80)
    || !integer(relationship.initialCloseness, 0, 100)
    || !integer(relationship.initialStrain, 0, 100)) {
    add("ORDINARY_LIFE_KEY_RELATIONSHIP_INVALID");
  }

  if (!isPlainObject(configuration.entities)
    || !Array.isArray(configuration.entities.instantiate)
    || !Array.isArray(configuration.entities.referenceOnly)) {
    add("ORDINARY_LIFE_ENTITIES_INVALID");
    return [...errors].sort();
  }

  const player = entityById(
    configuration,
    ORDINARY_LIFE_ENTITY_IDS.player,
  );
  if (!isPlainObject(player)
    || player.kind !== "person"
    || player.schemaVersion !== 1
    || !hasExactKeys(player.data, ["displayName", "occupation"])
    || player.data.displayName !== character?.displayName
    || player.data.occupation !== character?.occupation) {
    add("ORDINARY_LIFE_PLAYER_ENTITY_INVALID");
  }

  const keyPerson = entityById(
    configuration,
    ORDINARY_LIFE_ENTITY_IDS.relationship,
  );
  if (!isPlainObject(keyPerson)
    || keyPerson.kind !== "person"
    || keyPerson.schemaVersion !== 1
    || !hasExactKeys(keyPerson.data, ["displayName", "relationship"])
    || keyPerson.data.displayName !== relationship?.displayName
    || keyPerson.data.relationship !== relationship?.relationship) {
    add("ORDINARY_LIFE_RELATIONSHIP_ENTITY_INVALID");
  }

  return [...errors].sort();
}
