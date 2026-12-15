import { createHash } from "node:crypto";

import {
  OPENING_ENGINE_ADAPTER_VERSION,
} from "./opening-engine-handoff.mjs";

export const TAVERN_GAME_MODE_HANDOFF_ADAPTER_ID =
  "tavern.game-mode-handoff";
export const TAVERN_GAME_MODE_HANDOFF_ADAPTER_VERSION = "1.0.0";
export const TAVERN_GAME_MODE_HANDOFF_CONTRACT_VERSION = 1;
export const TAVERN_GAME_MODE_HANDOFF_PROTOCOL =
  "tavern-game-mode-handoff@1";

const SHA256 = /^sha256:[0-9a-f]{64}$/;
const IDENTIFIER = /^[a-z][a-z0-9._:-]{0,95}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/;

function adapterError(code, message, cause) {
  const error = new Error(
    message || code,
    cause === undefined ? undefined : { cause },
  );
  error.code = code;
  return error;
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalJson).join(",") + "]";
  }
  if (isPlainObject(value)) {
    return "{" + Object.keys(value)
      .filter(key => value[key] !== undefined)
      .sort()
      .map(key => JSON.stringify(key) + ":" + canonicalJson(value[key]))
      .join(",") + "}";
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return "sha256:" + createHash("sha256").update(value, "utf8").digest("hex");
}

function hostApi(tavern) {
  if (!tavern
    || tavern.capabilities?.gameModeHandoff !== 1
    || !tavern.gameModeHandoff
    || typeof tavern.gameModeHandoff.resolve !== "function"
    || typeof tavern.gameModeHandoff.initialize !== "function"
    || typeof tavern.gameModeHandoff.readback !== "function") {
    return null;
  }
  return tavern.gameModeHandoff;
}

function frozenSnapshot(frozenOpening) {
  if (!isPlainObject(frozenOpening)
    || typeof frozenOpening.gameId !== "string"
    || !frozenOpening.gameId.trim()
    || !Number.isSafeInteger(frozenOpening.frozenRevision)
    || frozenOpening.frozenRevision < 1
    || typeof frozenOpening.frozenOpeningId !== "string"
    || !frozenOpening.frozenOpeningId.trim()
    || typeof frozenOpening.snapshotDigest !== "string"
    || !SHA256.test(frozenOpening.snapshotDigest)) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_SNAPSHOT_INVALID",
      "Host GameMode handoff requires a frozen opening with a stable digest",
    );
  }
  return {
    schemaVersion: Number.isSafeInteger(frozenOpening.schemaVersion)
      && frozenOpening.schemaVersion > 0
      ? frozenOpening.schemaVersion
      : 1,
    snapshotDigest: frozenOpening.snapshotDigest,
    payload: structuredClone(frozenOpening),
  };
}

export function tavernGameModeHandoffRequestId({
  gameId,
  frozenOpening,
} = {}) {
  if (typeof gameId !== "string" || !gameId.trim()) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_GAME_REQUIRED",
      "Host GameMode handoff requires a gameId",
    );
  }
  frozenSnapshot(frozenOpening);
  const digest = sha256(canonicalJson({
    protocol: TAVERN_GAME_MODE_HANDOFF_PROTOCOL,
    gameId: gameId.trim(),
    frozenOpeningId: frozenOpening.frozenOpeningId,
    frozenRevision: frozenOpening.frozenRevision,
    snapshotDigest: frozenOpening.snapshotDigest,
  }));
  return "program-card-handoff:" + digest.slice(7, 39);
}

function mapEngine(value) {
  if (!isPlainObject(value)
    || typeof value.pluginId !== "string"
    || !value.pluginId.trim()
    || typeof value.gameMode !== "string"
    || !value.gameMode.trim()
    || !(typeof value.version === "string"
      || Number.isSafeInteger(value.version))) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff returned an invalid target engine identity",
    );
  }
  const pluginId = value.pluginId.trim();
  const gameMode = value.gameMode.trim();
  const version = String(value.version).trim();
  const providerKey = pluginId + ":" + gameMode;
  if (!IDENTIFIER.test(providerKey) || !VERSION.test(version)) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff target engine identity is not supported by this receipt contract",
    );
  }
  return { providerKey, gameMode, version };
}

function stringList(value, label) {
  if (value === undefined) return [];
  if (!Array.isArray(value)
    || value.length > 256
    || value.some(item =>
      typeof item !== "string" || !item.trim() || item.length > 256)) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff " + label + " must be a bounded string array",
    );
  }
  return [...new Set(value.map(item => item.trim()))];
}

function unsupportedFields(value) {
  return stringList(value, "unsupportedFields").map(slotId => ({
    slotId,
    reason: "目标引擎未证明该字段已由 GameMode handoff 接收。",
  }));
}

function hostProof(value, {
  snapshotDigest,
  gameModeKey = null,
  engine = null,
} = {}) {
  if (!isPlainObject(value)
    || value.accepted !== true
    || typeof value.gameModeKey !== "string"
    || !value.gameModeKey.trim()
    || value.snapshotDigest !== snapshotDigest
    || typeof value.stateDigest !== "string"
    || !SHA256.test(value.stateDigest)
    || !Number.isSafeInteger(value.revision)
    || value.revision < 1
    || !Number.isSafeInteger(value.currentRevision)
    || value.currentRevision < value.revision
    || (gameModeKey !== null && value.gameModeKey !== gameModeKey)) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff readback is missing or bound to another snapshot",
    );
  }
  const mappedEngine = mapEngine(value.engine);
  if (engine
    && (mappedEngine.providerKey !== engine.providerKey
      || mappedEngine.gameMode !== engine.gameMode
      || mappedEngine.version !== engine.version)) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff readback returned a different target engine",
    );
  }
  if (!isPlainObject(value.adapter)
    || value.adapter.contractVersion
      !== TAVERN_GAME_MODE_HANDOFF_CONTRACT_VERSION) {
    throw adapterError(
      "TAVERN_GAME_MODE_HANDOFF_PROOF_INVALID",
      "Host GameMode handoff readback returned an incompatible adapter contract",
    );
  }
  return {
    engine: mappedEngine,
    proof: {
      hostProof: {
        protocol: TAVERN_GAME_MODE_HANDOFF_PROTOCOL,
        gameModeKey: value.gameModeKey,
        revision: value.revision,
        currentRevision: value.currentRevision,
        contractVersion: value.adapter.contractVersion,
      },
      slotIds: stringList(value.slotIds, "slotIds"),
      unsupportedFields: unsupportedFields(value.unsupportedFields),
      snapshotDigest: value.snapshotDigest,
      stateDigest: value.stateDigest,
    },
  };
}

function ownOpeningTarget(resolved, ownGameModeKey, ownPluginId) {
  if (resolved?.gameModeKey === ownGameModeKey) return true;
  return resolved?.engine?.pluginId === ownPluginId
    && resolved?.engine?.gameMode === ownGameModeKey.split(":").slice(1).join(":");
}

function blockedReason(resolved) {
  const reason = resolved?.reason;
  const key = resolved?.gameModeKey
    ? "（" + resolved.gameModeKey + "）"
    : "";
  if (reason === "HANDOFF_UNSUPPORTED") {
    return "当前卡的目标 GameMode" + key
      + " 未声明 gameModeHandoff 能力，不能接收冻结起始包。";
  }
  if (reason === "NO_GAME_MODE") {
    return resolved?.gameModeKey
      ? "当前卡声明的目标 GameMode" + key
        + " 不存在或未加载，不能回退到其他引擎。"
      : "当前局没有可用的目标 GameMode。";
  }
  if (reason === "CONTRACT_VERSION_MISMATCH") {
    return "当前卡的目标 GameMode" + key
      + " 与宿主 GameMode handoff v1 契约不兼容。";
  }
  if (reason === "AMBIGUOUS_TARGET") {
    return "当前局存在多个可用的 GameMode handoff 目标，无法安全选择唯一引擎。";
  }
  if (reason === "PLUGIN_DISABLED") {
    return "目标 GameMode" + key + " 已被当前局停用，不能接收起始包。";
  }
  return "目标 GameMode" + key + " 拒绝了本次 handoff"
    + (typeof reason === "string" && reason.trim()
      ? "：" + reason.trim()
      : "。");
}

export function createTavernGameModeHandoffAdapter({
  tavern,
  ownGameModeKey = "dsht-program-card:opening",
  ownPluginId = "dsht-program-card",
  host = hostApi(tavern),
} = {}) {
  if (!host) return null;
  if (typeof ownGameModeKey !== "string" || !ownGameModeKey.trim()) {
    throw new TypeError(
      "Tavern GameMode handoff adapter requires an ownGameModeKey",
    );
  }

  async function resolveTarget({ gameId, frozenOpening, signal }) {
    signal?.throwIfAborted?.();
    const snapshot = frozenSnapshot(frozenOpening);
    const resolved = await host.resolve({
      gameId,
      contractVersion: TAVERN_GAME_MODE_HANDOFF_CONTRACT_VERSION,
      snapshot,
      signal,
    });
    signal?.throwIfAborted?.();
    if (!isPlainObject(resolved)
      || typeof resolved.supported !== "boolean"
      || !(resolved.reason === null || typeof resolved.reason === "string")) {
      throw adapterError(
        "TAVERN_GAME_MODE_HANDOFF_INVALID",
        "Host gameModeHandoff.resolve returned an invalid result",
      );
    }
    return { resolved, snapshot };
  }

  return Object.freeze({
    adapterId: TAVERN_GAME_MODE_HANDOFF_ADAPTER_ID,
    version: TAVERN_GAME_MODE_HANDOFF_ADAPTER_VERSION,
    contractVersion: OPENING_ENGINE_ADAPTER_VERSION,
    async supports({ frozenOpening, signal } = {}) {
      if (!isPlainObject(frozenOpening) || !frozenOpening.gameId) {
        return {
          supported: false,
          blocking: false,
          reason: "当前冻结快照缺少 gameId，无法查询宿主 GameMode handoff。",
        };
      }
      try {
        const { resolved } = await resolveTarget({
          gameId: frozenOpening.gameId,
          frozenOpening,
          signal,
        });
        if (resolved.supported === true) {
          return { supported: true, reason: null };
        }
        if (ownOpeningTarget(resolved, ownGameModeKey.trim(), ownPluginId)
          || (resolved.reason === "NO_GAME_MODE"
            && !resolved.gameModeKey)) {
          return {
            supported: false,
            blocking: false,
            reason: resolved.reason ?? null,
          };
        }
        return {
          supported: false,
          blocking: true,
          reason: blockedReason(resolved),
        };
      } catch (error) {
        if (signal?.aborted) throw error;
        return {
          supported: false,
          blocking: true,
          reason: "宿主 GameMode handoff 探测失败："
            + String(error?.message || error),
        };
      }
    },
    async initialize({ gameId, frozenOpening, signal } = {}) {
      if (typeof gameId !== "string" || !gameId.trim()) {
        throw adapterError(
          "TAVERN_GAME_MODE_HANDOFF_GAME_REQUIRED",
          "Host GameMode handoff initialize requires a gameId",
        );
      }
      const { resolved, snapshot } = await resolveTarget({
        gameId: gameId.trim(),
        frozenOpening,
        signal,
      });
      if (resolved.supported !== true) {
        throw adapterError(
          "TAVERN_GAME_MODE_HANDOFF_UNAVAILABLE",
          blockedReason(resolved),
        );
      }
      const requestId = tavernGameModeHandoffRequestId({
        gameId: gameId.trim(),
        frozenOpening,
      });
      const raw = await host.initialize({
        gameId: gameId.trim(),
        gameModeKey: resolved.gameModeKey,
        contractVersion: TAVERN_GAME_MODE_HANDOFF_CONTRACT_VERSION,
        snapshot,
        requestId,
        signal,
      });
      signal?.throwIfAborted?.();
      const verified = hostProof(raw, {
        snapshotDigest: snapshot.snapshotDigest,
        gameModeKey: resolved.gameModeKey,
        engine: mapEngine(resolved.engine),
      });
      return {
        accepted: true,
        engine: verified.engine,
        unsupportedFields: verified.proof.unsupportedFields,
      };
    },
    async readback({ gameId, frozenOpening, engine, signal } = {}) {
      if (typeof gameId !== "string" || !gameId.trim()) {
        throw adapterError(
          "TAVERN_GAME_MODE_HANDOFF_GAME_REQUIRED",
          "Host GameMode handoff readback requires a gameId",
        );
      }
      const snapshot = frozenSnapshot(frozenOpening);
      const expectedEngine = mapEngine({
        pluginId: engine?.providerKey?.split(":").slice(0, -1).join(":"),
        gameMode: engine?.gameMode,
        version: engine?.version,
      });
      const raw = await host.readback({
        gameId: gameId.trim(),
        gameModeKey: expectedEngine.providerKey,
        snapshotDigest: snapshot.snapshotDigest,
        signal,
      });
      signal?.throwIfAborted?.();
      const verified = hostProof(raw, {
        snapshotDigest: snapshot.snapshotDigest,
        gameModeKey: expectedEngine.providerKey,
        engine: expectedEngine,
      });
      return {
        snapshotDigest: verified.proof.snapshotDigest,
        stateDigest: verified.proof.stateDigest,
        slotIds: verified.proof.slotIds,
        hostProof: verified.proof.hostProof,
      };
    },
  });
}

