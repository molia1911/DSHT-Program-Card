import {
  ORDINARY_LIFE_ACTION_KIND,
  ORDINARY_LIFE_PROFILE_REF,
} from "./constants.mjs";

const SLOTS = Object.freeze(["morning", "afternoon", "evening"]);
const ACTIONS = new Set(["work", "rest", "connect"]);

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

function integer(value, minimum, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value)
    && value >= minimum
    && value <= maximum;
}

function engineError(code, message, details) {
  const error = new Error(message || code);
  error.code = code;
  if (details !== undefined) error.details = details;
  return error;
}

function validateLifeState(state) {
  const life = state?.runtime?.ordinaryLife;
  if (!isPlainObject(state)
    || state.lifecycle?.phase !== "playable"
    || state.initializationReceipt?.profile?.id !== ORDINARY_LIFE_PROFILE_REF.id
    || state.initializationReceipt?.profile?.version !== ORDINARY_LIFE_PROFILE_REF.version
    || !isPlainObject(state.runtime)
    || state.runtime.schemaVersion !== 1
    || !isPlainObject(life)
    || !integer(life.day, 1)
    || !SLOTS.includes(life.slot)
    || typeof life.location !== "string"
    || !life.location.trim()
    || !integer(life.energy, 0, 10)
    || life.maxEnergy !== 10
    || !integer(life.money, 0)
    || !integer(life.debt, 0)
    || !integer(life.dailyWage, 1)
    || !integer(life.dailyCost, 0)
    || !isPlainObject(life.relationship)
    || typeof life.relationship.displayName !== "string"
    || typeof life.relationship.label !== "string"
    || !integer(life.relationship.closeness, 0, 100)
    || !integer(life.relationship.strain, 0, 100)
    || !integer(life.relationship.lastContactDay, 0)) {
    throw engineError(
      "ORDINARY_LIFE_STATE_INVALID",
      "Playable advance requires a complete authoritative Ordinary Life state",
    );
  }
}

function validateInput(input) {
  if (!hasExactKeys(input, ["kind", "schemaVersion", "action"])
    || input.kind !== ORDINARY_LIFE_ACTION_KIND
    || input.schemaVersion !== 1
    || typeof input.action !== "string"
    || !ACTIONS.has(input.action)) {
    throw engineError(
      "ORDINARY_LIFE_ACTION_INVALID",
      "Ordinary Life action must be work, rest, or connect",
    );
  }
}

function applyAction(life, action) {
  if (action === "work") {
    if (life.energy < 2) {
      throw engineError(
        "ORDINARY_LIFE_ENERGY_INSUFFICIENT",
        "At least 2 energy is required to work",
        { requiredEnergy: 2, currentEnergy: life.energy },
      );
    }
    life.energy -= 2;
    life.money += life.dailyWage;
    life.location = "workplace";
    return {
      type: "ordinary-life-action-applied",
      action,
      summary: "你完成了一段工作，换回了今天的收入，也消耗了体力。",
      changes: {
        energy: -2,
        money: life.dailyWage,
        closeness: 0,
        strain: 0,
        debt: 0,
      },
    };
  }

  if (action === "rest") {
    const before = life.energy;
    life.energy = Math.min(life.maxEnergy, life.energy + 3);
    life.location = "home";
    return {
      type: "ordinary-life-action-applied",
      action,
      summary: "你停下来恢复自己，体力和精神得到了一些缓和。",
      changes: {
        energy: life.energy - before,
        money: 0,
        closeness: 0,
        strain: 0,
        debt: 0,
      },
    };
  }

  if (life.energy < 1) {
    throw engineError(
      "ORDINARY_LIFE_ENERGY_INSUFFICIENT",
      "At least 1 energy is required to connect",
      { requiredEnergy: 1, currentEnergy: life.energy },
    );
  }
  life.energy -= 1;
  life.location = "outside";
  life.relationship.lastContactDay = life.day;
  const tense = life.relationship.strain >= 8;
  const closenessBefore = life.relationship.closeness;
  const strainBefore = life.relationship.strain;
  if (tense) {
    life.relationship.closeness = Math.min(
      100,
      life.relationship.closeness + 1,
    );
    life.relationship.strain = Math.max(0, life.relationship.strain - 1);
  } else {
    life.relationship.closeness = Math.min(
      100,
      life.relationship.closeness + 2,
    );
    life.relationship.strain = Math.max(0, life.relationship.strain - 2);
  }
  return {
    type: "ordinary-life-action-applied",
    action,
    summary: tense
      ? "你主动靠近对方，气氛仍然有些紧张，但关系没有继续恶化。"
      : "你把时间留给了重要的人，彼此的距离近了一点。",
    changes: {
      energy: -1,
      money: 0,
      closeness: life.relationship.closeness - closenessBefore,
      strain: life.relationship.strain - strainBefore,
      debt: 0,
    },
  };
}

function finishSlot(life, events) {
  const slotIndex = SLOTS.indexOf(life.slot);
  if (slotIndex < SLOTS.length - 1) {
    life.slot = SLOTS[slotIndex + 1];
    return;
  }

  const paid = Math.min(life.money, life.dailyCost);
  const unpaid = life.dailyCost - paid;
  life.money -= paid;
  life.debt += unpaid;
  let neglect = 0;
  if (life.day - life.relationship.lastContactDay >= 2) {
    const before = life.relationship.strain;
    life.relationship.strain = Math.min(100, life.relationship.strain + 1);
    neglect = life.relationship.strain - before;
  }
  const energyBefore = life.energy;
  life.energy = Math.min(life.maxEnergy, life.energy + 3);
  life.day += 1;
  life.slot = "morning";
  life.location = "home";
  events.push({
    type: "ordinary-life-day-advanced",
    action: "advance-day",
    summary: unpaid > 0
      ? "新的一天开始了。你没有付清今天的生活费用，欠款增加了。"
      : "新的一天开始了，今天的生活费用已经结清。",
    changes: {
      day: 1,
      energy: life.energy - energyBefore,
      money: -paid,
      strain: neglect,
      debt: unpaid,
    },
  });
}

/**
 * Pure authoritative advance for the first ordinary-life loop. The returned
 * candidate state is committed only by DSH; this function never writes the
 * repository or invokes the host advance callback.
 */
export async function advanceOrdinaryLifeState({
  state,
  input,
  signal,
} = {}) {
  signal?.throwIfAborted?.();
  validateLifeState(state);
  validateInput(input);

  const next = structuredClone(state);
  const life = next.runtime.ordinaryLife;
  const events = [applyAction(life, input.action)];
  finishSlot(life, events);
  life.lastEvent = structuredClone(events[events.length - 1]);
  signal?.throwIfAborted?.();
  return { state: next, events };
}
