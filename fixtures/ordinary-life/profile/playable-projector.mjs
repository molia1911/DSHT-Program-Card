import {
  ORDINARY_LIFE_ENTITY_IDS,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";

const SLOT_LABELS = Object.freeze({
  morning: "上午",
  afternoon: "下午",
  evening: "夜晚",
});

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function action(id, label, enabled, reason = null) {
  return { id, label, enabled, reason };
}

/**
 * Produces the safe, browser-facing ordinary-life projection. It omits the
 * initialization Receipt, Provider evidence and any unrelated GameMode data.
 */
export function projectOrdinaryLifePlayableState({ state } = {}) {
  if (!isPlainObject(state)
    || state.lifecycle?.phase !== "playable"
    || state.initializationReceipt?.profile?.id !== ORDINARY_LIFE_PROFILE_REF.id
    || state.initializationReceipt?.profile?.version !== ORDINARY_LIFE_PROFILE_REF.version
    || !isPlainObject(state.runtime?.ordinaryLife)
    || !isPlainObject(state.runtime?.entities)) {
    throw new TypeError("Ordinary Life projection requires complete playable state");
  }

  const life = state.runtime.ordinaryLife;
  const player = state.runtime.entities[ORDINARY_LIFE_ENTITY_IDS.player];
  const keyPerson = state.runtime.entities[ORDINARY_LIFE_ENTITY_IDS.relationship];
  if (!isPlainObject(player?.data) || !isPlainObject(keyPerson?.data)) {
    throw new TypeError("Ordinary Life projection requires both runtime entities");
  }

  return {
    scene: {
      day: life.day,
      slot: life.slot,
      slotLabel: SLOT_LABELS[life.slot] ?? life.slot,
      location: life.location,
      player: {
        displayName: player.data.displayName,
        occupation: player.data.occupation,
      },
    },
    resources: {
      energy: life.energy,
      maxEnergy: life.maxEnergy,
      money: life.money,
      debt: life.debt,
      dailyWage: life.dailyWage,
      dailyCost: life.dailyCost,
    },
    relationship: {
      displayName: life.relationship.displayName,
      label: life.relationship.label,
      closeness: life.relationship.closeness,
      strain: life.relationship.strain,
      lastContactDay: life.relationship.lastContactDay,
    },
    actions: [
      action(
        "work",
        "去工作",
        life.energy >= 2,
        life.energy >= 2 ? null : "需要至少 2 点体力",
      ),
      action("rest", "休息", true),
      action(
        "connect",
        "联系重要的人",
        life.energy >= 1,
        life.energy >= 1 ? null : "需要至少 1 点体力",
      ),
    ],
    lastEvent: structuredClone(life.lastEvent),
  };
}
