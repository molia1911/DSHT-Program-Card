"""Test-only reference decisions for Initialization Request / Receipt.

These helpers model the written Phase 5.2-5.3 contract. They are not a
production state machine, DSH provider, or persistence implementation.
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
REQUEST_SCHEMA_PATH = REPO_ROOT / "schemas" / "flyleaf-initialization-request-v1.schema.json"
RECEIPT_SCHEMA_PATH = REPO_ROOT / "schemas" / "flyleaf-initialization-receipt-v1.schema.json"

with REQUEST_SCHEMA_PATH.open("r", encoding="utf-8") as handle:
    REQUEST_SCHEMA: dict[str, Any] = json.load(handle)

with RECEIPT_SCHEMA_PATH.open("r", encoding="utf-8") as handle:
    RECEIPT_SCHEMA: dict[str, Any] = json.load(handle)


def schema_errors(schema: dict[str, Any], instance: dict[str, Any]) -> list[str]:
    validator = Draft202012Validator(schema)
    return [error.message for error in validator.iter_errors(instance)]


IDENTITY_FIELDS = (
    "openingSessionId",
    "initializationRequestId",
    "gameModeActionId",
    "resolvedSnapshotId",
    "resolvedRevision",
    "draftId",
    "draftRevision",
    "resolverVersion",
    "resolvedDigest",
)
RECEIPT_IDENTITY_FIELDS = IDENTITY_FIELDS[1:]


def _same_fields(left: dict[str, Any], right: dict[str, Any], fields: tuple[str, ...]) -> bool:
    return all(left.get(field) == right.get(field) for field in fields)


def _blocked(reason: str) -> dict[str, Any]:
    return {"decision": "BLOCKED", "reason": reason, "shouldApply": False}


def _valid_playable_receipt(
    receipt: dict[str, Any] | None, opening_session_id: str
) -> bool:
    return bool(
        isinstance(receipt, dict)
        and receipt.get("schemaVersion") == 1
        and receipt.get("phase") == "playable"
        and receipt.get("openingSessionId") == opening_session_id
        and isinstance(receipt.get("initialization"), dict)
    )


def request_decision(
    game_mode_state: dict[str, Any] | None,
    receipt: dict[str, Any] | None,
    attempt: dict[str, Any] | None,
    request: dict[str, Any],
    *,
    snapshot_frozen: bool,
) -> dict[str, Any]:
    """Decide whether a request may dispatch, retry, or must be read as done."""
    if not isinstance(game_mode_state, dict):
        return _blocked("GAME_MODE_STATE_UNAVAILABLE")

    phase = game_mode_state.get("lifecycle", {}).get("phase")
    session_id = game_mode_state.get("openingSessionId")
    if phase not in ("opening_pending", "playable"):
        return _blocked("INITIALIZATION_STATE_CONFLICT")
    if session_id != request.get("openingSessionId"):
        return _blocked("OPENING_SESSION_MISMATCH")

    if phase == "playable":
        if not _valid_playable_receipt(receipt, session_id):
            return _blocked("INITIALIZATION_STATE_CONFLICT")
        receipt_request = receipt["initialization"]
        request_id = request.get("initializationRequestId")
        if receipt_request.get("initializationRequestId") == request_id:
            if _same_fields(receipt, request, ("openingSessionId",)) and _same_fields(
                receipt_request, request, RECEIPT_IDENTITY_FIELDS
            ):
                return {
                    "decision": "ALREADY_COMPLETED",
                    "reason": None,
                    "shouldApply": False,
                }
            return _blocked("INITIALIZATION_REQUEST_CONFLICT")
        return _blocked("INITIALIZATION_ALREADY_APPLIED")

    if receipt is not None:
        return _blocked("INITIALIZATION_STATE_CONFLICT")
    if not snapshot_frozen:
        return _blocked("RESOLVED_SNAPSHOT_NOT_FOUND")
    if attempt is None:
        return {"decision": "DISPATCH_NEW", "reason": None, "shouldApply": True}
    if not _same_fields(attempt, request, IDENTITY_FIELDS):
        return _blocked("INITIALIZATION_REQUEST_CONFLICT")

    status = attempt.get("status")
    if status == "prepared":
        return {"decision": "DISPATCH_PREPARED", "reason": None, "shouldApply": True}
    if status in ("submitting", "outcome_unknown"):
        return {"decision": "RETRY_SAME_REQUEST", "reason": None, "shouldApply": True}
    if status == "rejected":
        return _blocked("INITIALIZATION_ATTEMPT_REJECTED")
    return _blocked("INITIALIZATION_STATE_CONFLICT")


def recovery_decision(
    game_mode_state: dict[str, Any] | None,
    receipt: dict[str, Any] | None,
    session_record: dict[str, Any],
    *,
    current_game_id: str,
) -> dict[str, Any]:
    """Return a safe index-recovery action without performing any writes."""
    if not isinstance(game_mode_state, dict):
        return {"decision": "WAIT_FOR_GAME_MODE", "reason": "GAME_MODE_STATE_UNAVAILABLE"}

    game_session_id = game_mode_state.get("openingSessionId")
    if session_record.get("openingSessionId") != game_session_id:
        return {"decision": "FAIL_CLOSED", "reason": "OPENING_SESSION_MISMATCH"}

    phase = game_mode_state.get("lifecycle", {}).get("phase")
    attempt = session_record.get("initializationAttempt")
    runtime_link = session_record.get("runtimeLink")

    if phase == "opening_pending":
        if receipt is not None:
            return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_STATE_CONFLICT"}
        if session_record.get("status") == "runtime_linked" or runtime_link is not None:
            return {"decision": "FAIL_CLOSED", "reason": "RUNTIME_LINK_WITHOUT_RECEIPT"}
        if attempt is None:
            return {"decision": "NO_ACTION", "reason": None}
        if attempt.get("openingSessionId") != game_session_id:
            return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_REQUEST_CONFLICT"}
        status = attempt.get("status")
        if status in ("prepared", "submitting", "outcome_unknown"):
            return {"decision": "RESUME_SAME_REQUEST", "reason": None}
        if status == "rejected":
            return {"decision": "KEEP_REJECTED", "reason": None}
        return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_STATE_CONFLICT"}

    if phase == "playable":
        if not _valid_playable_receipt(receipt, game_session_id):
            return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_RECEIPT_MISSING_OR_INVALID"}
        if attempt is None or not _same_fields(
            attempt, receipt["initialization"], RECEIPT_IDENTITY_FIELDS
        ):
            return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_RECEIPT_MISMATCH"}
        if attempt.get("openingSessionId") != game_session_id:
            return {"decision": "FAIL_CLOSED", "reason": "OPENING_SESSION_MISMATCH"}
        if attempt.get("status") not in ("prepared", "submitting", "outcome_unknown", "succeeded"):
            return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_STATE_CONFLICT"}

        if (
            attempt.get("status") == "succeeded"
            and isinstance(runtime_link, dict)
            and runtime_link.get("gameId") == current_game_id
        ):
            return {"decision": "NO_OP_ALREADY_LINKED", "reason": None}
        return {"decision": "REPAIR_RUNTIME_LINK", "reason": None}

    return {"decision": "FAIL_CLOSED", "reason": "INITIALIZATION_STATE_CONFLICT"}


def valid_resolved_configuration(request: dict[str, Any] | None = None) -> dict[str, Any]:
    request = request or valid_request()
    return {
        "openingSession": {
            "openingSessionId": request["openingSessionId"],
            "draftId": request["draftId"],
            "draftRevision": request["draftRevision"],
        },
        "target": {
            "cardId": "dsh-card-id",
            "cardRevision": "card-revision-7",
            "runtime": {
                "kind": "dsh-game-mode",
                "providerKey": "flyleaf-program:life-simulation",
                "gameModeVersion": 1,
                "adapterContract": {"id": "flyleaf.runtime-adapter", "version": 1},
            },
        },
        "profile": {"id": "life-simulation", "version": "1.0.0"},
        "modules": {
            "enabled": ["world-state", "character-state"],
            "data": {"world-state": {}, "character-state": {}},
        },
        "entities": {
            "instantiate": [{
                "localId": "player-character",
                "kind": "person",
                "schemaVersion": 1,
                "data": {},
            }],
            "referenceOnly": [{
                "localId": "mentioned-person",
                "kind": "person",
                "schemaVersion": 1,
                "data": {},
            }],
        },
    }


def receipt_semantic_errors(
    receipt: dict[str, Any],
    request: dict[str, Any],
    resolved_config: dict[str, Any],
    game_mode_state: dict[str, Any],
    runtime_entity_registry: dict[str, dict[str, Any]],
) -> list[str]:
    """Test-only cross-object and runtime registration checks for a Receipt."""
    errors: list[str] = []
    session_id = request.get("openingSessionId")
    if not (
        receipt.get("openingSessionId")
        == resolved_config.get("openingSession", {}).get("openingSessionId")
        == game_mode_state.get("openingSessionId")
        == session_id
    ):
        errors.append("RECEIPT_SESSION_MISMATCH")

    if game_mode_state.get("lifecycle", {}).get("phase") != "playable":
        errors.append("GAME_MODE_NOT_PLAYABLE")
    if receipt.get("phase") != "playable":
        errors.append("RECEIPT_NOT_PLAYABLE")

    receipt_initialization = receipt.get("initialization", {})
    if not _same_fields(receipt_initialization, request, RECEIPT_IDENTITY_FIELDS):
        errors.append("RECEIPT_REQUEST_BINDING_MISMATCH")

    target = resolved_config.get("target", {})
    receipt_target = receipt.get("target", {})
    if (
        receipt_target.get("cardId") != target.get("cardId")
        or receipt_target.get("cardRevision") != target.get("cardRevision")
    ):
        errors.append("RECEIPT_TARGET_MISMATCH")

    expected_runtime = target.get("runtime", {})
    receipt_provider = receipt.get("provider", {})
    if (
        receipt_provider.get("providerKey") != expected_runtime.get("providerKey")
        or receipt_provider.get("gameModeVersion") != expected_runtime.get("gameModeVersion")
        or receipt_provider.get("adapterContract") != expected_runtime.get("adapterContract")
    ):
        errors.append("RECEIPT_PROVIDER_MISMATCH")

    if receipt.get("profile") != resolved_config.get("profile"):
        errors.append("RECEIPT_PROFILE_MISMATCH")

    expected_modules = set(resolved_config.get("modules", {}).get("enabled", []))
    actual_modules = receipt.get("enabledModules", [])
    if len(actual_modules) != len(set(actual_modules)) or set(actual_modules) != expected_modules:
        errors.append("RECEIPT_MODULE_SET_MISMATCH")

    expected_entities = {
        item["localId"]: item for item in resolved_config.get("entities", {}).get("instantiate", [])
    }
    bindings = receipt.get("entityBindings", [])
    binding_ids = [item.get("localId") for item in bindings]
    runtime_ids = [item.get("runtimeEntityId") for item in bindings]
    if (
        len(binding_ids) != len(set(binding_ids))
        or set(binding_ids) != set(expected_entities)
    ):
        errors.append("RECEIPT_ENTITY_BINDING_SET_MISMATCH")
    if len(runtime_ids) != len(set(runtime_ids)):
        errors.append("RECEIPT_RUNTIME_ENTITY_ID_DUPLICATE")

    for binding in bindings:
        local_id = binding.get("localId")
        expected = expected_entities.get(local_id)
        if expected is not None and binding.get("kind") != expected.get("kind"):
            errors.append("RECEIPT_ENTITY_KIND_MISMATCH")
        runtime_id = binding.get("runtimeEntityId")
        registered = runtime_entity_registry.get(runtime_id)
        if registered is None:
            errors.append("RECEIPT_RUNTIME_ENTITY_NOT_REGISTERED")
        elif registered.get("kind") != binding.get("kind"):
            errors.append("RECEIPT_RUNTIME_ENTITY_KIND_MISMATCH")

    return sorted(set(errors))


def valid_request() -> dict[str, Any]:
    return {
        "kind": "initialize-opening-session",
        "schemaVersion": 1,
        "openingSessionId": "os_001",
        "initializationRequestId": "init_001",
        "gameModeActionId": "dsh-init-001",
        "resolvedSnapshotId": "roc_001",
        "resolvedRevision": 2,
        "draftId": "draft_001",
        "draftRevision": 8,
        "resolverVersion": 1,
        "resolvedDigest": "sha256:" + "a" * 64,
    }


def pending_game_mode() -> dict[str, Any]:
    return {
        "openingSessionId": "os_001",
        "lifecycle": {"phase": "opening_pending"},
    }


def playable_game_mode() -> dict[str, Any]:
    state = pending_game_mode()
    state["lifecycle"]["phase"] = "playable"
    return state


def valid_receipt(request: dict[str, Any] | None = None) -> dict[str, Any]:
    request = request or valid_request()
    return {
        "schemaVersion": 1,
        "phase": "playable",
        "openingSessionId": request["openingSessionId"],
        "target": {
            "cardId": "dsh-card-id",
            "cardRevision": "card-revision-7",
        },
        "provider": {
            "providerKey": "flyleaf-program:life-simulation",
            "gameModeVersion": 1,
            "adapterContract": {
                "id": "flyleaf.runtime-adapter",
                "version": 1,
            },
        },
        "profile": {"id": "life-simulation", "version": "1.0.0"},
        "initialization": {
            field: request[field] for field in RECEIPT_IDENTITY_FIELDS
        },
        "enabledModules": ["world-state", "character-state"],
        "entityBindings": [{
            "localId": "player-character",
            "runtimeEntityId": "person_001",
            "kind": "person",
        }],
        "initializedAt": 0,
    }


def attempt_record(
    request: dict[str, Any] | None = None, status: str = "submitting"
) -> dict[str, Any]:
    record = dict(request or valid_request())
    record["status"] = status
    return record


def session_record(
    request: dict[str, Any] | None = None,
    status: str = "initializing",
    runtime_link: dict[str, Any] | None = None,
    attempt_status: str = "submitting",
) -> dict[str, Any]:
    request = request or valid_request()
    return {
        "openingSessionId": request["openingSessionId"],
        "status": status,
        "initializationAttempt": attempt_record(request, attempt_status),
        "runtimeLink": runtime_link,
    }


class InitializationRequestSchemaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = valid_request()

    def test_request_schema_is_valid_draft_2020_12(self):
        Draft202012Validator.check_schema(REQUEST_SCHEMA)

    def test_valid_request_passes_schema(self):
        self.assertEqual(schema_errors(REQUEST_SCHEMA, self.request), [])

    def test_request_rejects_unknown_top_level_payload_fields(self):
        self.request["profile"] = {"id": "life-simulation", "version": "1.0.0"}
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))

    def test_request_rejects_client_supplied_target_or_module_payloads(self):
        self.request["target"] = {"cardId": "forged-card"}
        self.request["modules"] = {"enabled": ["world-state"], "data": {}}
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))

    def test_request_kind_and_schema_version_are_fixed(self):
        self.request["kind"] = "ordinary-game-action"
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))
        self.request["kind"] = "initialize-opening-session"
        self.request["schemaVersion"] = 2
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))

    def test_request_requires_each_identity_field(self):
        for field in (
            "openingSessionId", "initializationRequestId", "gameModeActionId",
            "resolvedSnapshotId", "resolvedRevision", "draftId", "draftRevision",
            "resolverVersion", "resolvedDigest",
        ):
            with self.subTest(field=field):
                instance = dict(valid_request())
                del instance[field]
                self.assertTrue(schema_errors(REQUEST_SCHEMA, instance))

    def test_request_rejects_empty_opaque_ids(self):
        self.request["initializationRequestId"] = ""
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))

    def test_request_revisions_and_resolver_version_must_be_positive_integers(self):
        for field in ("resolvedRevision", "draftRevision", "resolverVersion"):
            with self.subTest(field=field):
                instance = dict(valid_request())
                instance[field] = 0
                self.assertTrue(schema_errors(REQUEST_SCHEMA, instance))

    def test_request_rejects_non_integer_revision(self):
        self.request["draftRevision"] = "8"
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))

    def test_request_digest_must_be_sha256_hex(self):
        self.request["resolvedDigest"] = "sha256:not-a-digest"
        self.assertTrue(schema_errors(REQUEST_SCHEMA, self.request))


class InitializationReceiptSchemaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.receipt = valid_receipt()

    def test_receipt_schema_is_valid_draft_2020_12(self):
        Draft202012Validator.check_schema(RECEIPT_SCHEMA)

    def test_valid_receipt_passes_schema(self):
        self.assertEqual(schema_errors(RECEIPT_SCHEMA, self.receipt), [])

    def test_receipt_phase_must_be_playable(self):
        self.receipt["phase"] = "opening_pending"
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_rejects_unknown_top_level_fields(self):
        self.receipt["resolvedConfiguration"] = {"secret": "not-allowed"}
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_requires_target_provider_profile_and_initialization_identity(self):
        for field in ("target", "provider", "profile", "initialization"):
            with self.subTest(field=field):
                instance = valid_receipt()
                del instance[field]
                self.assertTrue(schema_errors(RECEIPT_SCHEMA, instance))

    def test_receipt_digest_must_be_sha256_hex(self):
        self.receipt["initialization"]["resolvedDigest"] = "sha256:broken"
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_profile_version_must_be_semver(self):
        self.receipt["profile"]["version"] = "latest"
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_enabled_modules_must_be_unique(self):
        self.receipt["enabledModules"].append("world-state")
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_entity_binding_requires_local_runtime_identity_and_kind(self):
        self.receipt["entityBindings"][0].pop("runtimeEntityId")
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_rejects_extra_entity_binding_fields(self):
        self.receipt["entityBindings"][0]["secret"] = "not-allowed"
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_allows_an_empty_entity_binding_list(self):
        self.receipt["entityBindings"] = []
        self.assertEqual(schema_errors(RECEIPT_SCHEMA, self.receipt), [])

    def test_receipt_initialized_at_is_nonnegative_epoch_milliseconds(self):
        self.receipt["initializedAt"] = -1
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))
        self.receipt["initializedAt"] = "2026-12-09T09:00:00Z"
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))

    def test_receipt_target_revision_accepts_string_or_integer(self):
        self.receipt["target"]["cardRevision"] = 12
        self.assertEqual(schema_errors(RECEIPT_SCHEMA, self.receipt), [])
        self.receipt["target"]["cardRevision"] = {"revision": 12}
        self.assertTrue(schema_errors(RECEIPT_SCHEMA, self.receipt))


class InitializationReceiptSemanticTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = valid_request()
        self.receipt = valid_receipt(self.request)
        self.resolved = valid_resolved_configuration(self.request)
        self.game_mode = playable_game_mode()
        self.registry = {"person_001": {"kind": "person"}}

    def errors(self) -> list[str]:
        return receipt_semantic_errors(
            self.receipt, self.request, self.resolved, self.game_mode, self.registry
        )

    def test_valid_receipt_matches_request_config_and_registered_entities(self):
        self.assertEqual(self.errors(), [])

    def test_receipt_must_match_current_opening_session_in_all_sources(self):
        self.receipt["openingSessionId"] = "os_other"
        self.assertIn("RECEIPT_SESSION_MISMATCH", self.errors())

    def test_receipt_is_not_authoritative_when_game_mode_is_not_playable(self):
        self.game_mode["lifecycle"]["phase"] = "opening_pending"
        self.assertIn("GAME_MODE_NOT_PLAYABLE", self.errors())

    def test_receipt_initialization_identity_must_match_the_request(self):
        self.receipt["initialization"]["resolvedDigest"] = "sha256:" + "b" * 64
        self.assertIn("RECEIPT_REQUEST_BINDING_MISMATCH", self.errors())
        self.receipt["initialization"]["resolvedDigest"] = self.request["resolvedDigest"]
        self.receipt["initialization"]["gameModeActionId"] = "dsh-init-another"
        self.assertIn("RECEIPT_REQUEST_BINDING_MISMATCH", self.errors())

    def test_receipt_target_must_match_frozen_resolved_configuration(self):
        self.receipt["target"]["cardRevision"] = "older-card-revision"
        self.assertIn("RECEIPT_TARGET_MISMATCH", self.errors())

    def test_receipt_provider_and_adapter_contract_must_match_target_runtime(self):
        self.receipt["provider"]["providerKey"] = "other:provider"
        self.assertIn("RECEIPT_PROVIDER_MISMATCH", self.errors())

    def test_receipt_profile_must_match_selected_profile(self):
        self.receipt["profile"]["version"] = "2.0.0"
        self.assertIn("RECEIPT_PROFILE_MISMATCH", self.errors())

    def test_receipt_enabled_modules_must_exactly_match_resolved_configuration(self):
        self.receipt["enabledModules"].remove("character-state")
        self.assertIn("RECEIPT_MODULE_SET_MISMATCH", self.errors())

    def test_receipt_entity_bindings_must_match_only_instantiated_local_ids(self):
        self.receipt["entityBindings"][0]["localId"] = "mentioned-person"
        self.assertIn("RECEIPT_ENTITY_BINDING_SET_MISMATCH", self.errors())

    def test_receipt_entity_binding_kind_must_match_declared_entity_kind(self):
        self.receipt["entityBindings"][0]["kind"] = "place"
        self.registry["person_001"]["kind"] = "place"
        self.assertIn("RECEIPT_ENTITY_KIND_MISMATCH", self.errors())

    def test_runtime_entity_ids_must_be_unique(self):
        self.resolved["entities"]["instantiate"].append({
            "localId": "side-character",
            "kind": "person",
            "schemaVersion": 1,
            "data": {},
        })
        self.receipt["entityBindings"].append({
            "localId": "side-character",
            "runtimeEntityId": "person_001",
            "kind": "person",
        })
        self.assertIn("RECEIPT_RUNTIME_ENTITY_ID_DUPLICATE", self.errors())

    def test_receipt_must_reference_entities_registered_in_game_mode(self):
        self.registry.clear()
        self.assertIn("RECEIPT_RUNTIME_ENTITY_NOT_REGISTERED", self.errors())

    def test_registered_runtime_entity_kind_must_match_receipt_binding(self):
        self.registry["person_001"]["kind"] = "place"
        self.assertIn("RECEIPT_RUNTIME_ENTITY_KIND_MISMATCH", self.errors())


class InitializationRequestDecisionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = valid_request()
        self.game_mode = pending_game_mode()

    def decide(
        self,
        attempt: dict[str, Any] | None = None,
        receipt: dict[str, Any] | None = None,
        *,
        frozen: bool = True,
    ) -> dict[str, Any]:
        return request_decision(
            self.game_mode, receipt, attempt, self.request,
            snapshot_frozen=frozen,
        )

    def test_frozen_snapshot_without_prior_attempt_allows_first_dispatch(self):
        result = self.decide()
        self.assertEqual(result["decision"], "DISPATCH_NEW")
        self.assertTrue(result["shouldApply"])

    def test_snapshot_must_be_frozen_before_dispatch(self):
        result = self.decide(frozen=False)
        self.assertEqual(result, _blocked("RESOLVED_SNAPSHOT_NOT_FOUND"))

    def test_request_must_match_current_opening_session(self):
        self.request["openingSessionId"] = "os_other"
        self.assertEqual(
            self.decide(),
            _blocked("OPENING_SESSION_MISMATCH"),
        )

    def test_same_request_and_digest_can_retry_after_submitting(self):
        result = self.decide(attempt_record(self.request, "submitting"))
        self.assertEqual(result["decision"], "RETRY_SAME_REQUEST")
        self.assertTrue(result["shouldApply"])

    def test_same_request_and_digest_can_resume_after_unknown_outcome(self):
        result = self.decide(attempt_record(self.request, "outcome_unknown"))
        self.assertEqual(result["decision"], "RETRY_SAME_REQUEST")

    def test_same_request_id_cannot_change_snapshot_or_digest(self):
        attempt = attempt_record(self.request)
        attempt["resolvedDigest"] = "sha256:" + "b" * 64
        self.assertEqual(
            self.decide(attempt=attempt),
            _blocked("INITIALIZATION_REQUEST_CONFLICT"),
        )
        attempt = attempt_record(self.request)
        attempt["resolvedSnapshotId"] = "roc_other"
        self.assertEqual(
            self.decide(attempt=attempt),
            _blocked("INITIALIZATION_REQUEST_CONFLICT"),
        )

    def test_deterministically_rejected_request_cannot_be_reused(self):
        result = self.decide(attempt_record(self.request, "rejected"))
        self.assertEqual(
            result,
            _blocked("INITIALIZATION_ATTEMPT_REJECTED"),
        )

    def test_previously_playable_exact_receipt_returns_completed_without_reapplying(self):
        self.game_mode = playable_game_mode()
        result = self.decide(receipt=valid_receipt(self.request))
        self.assertEqual(result["decision"], "ALREADY_COMPLETED")
        self.assertFalse(result["shouldApply"])

    def test_same_request_id_with_different_digest_conflicts_after_playable(self):
        self.game_mode = playable_game_mode()
        receipt = valid_receipt(self.request)
        receipt["initialization"]["resolvedDigest"] = "sha256:" + "b" * 64
        self.assertEqual(
            self.decide(receipt=receipt),
            _blocked("INITIALIZATION_REQUEST_CONFLICT"),
        )

    def test_new_request_after_playable_is_already_applied(self):
        self.game_mode = playable_game_mode()
        receipt = valid_receipt(self.request)
        self.request["initializationRequestId"] = "init_new"
        self.assertEqual(
            self.decide(receipt=receipt),
            _blocked("INITIALIZATION_ALREADY_APPLIED"),
        )

    def test_playable_state_without_receipt_fails_closed(self):
        self.game_mode = playable_game_mode()
        self.assertEqual(
            self.decide(),
            _blocked("INITIALIZATION_STATE_CONFLICT"),
        )

    def test_pending_state_with_receipt_is_inconsistent(self):
        self.assertEqual(
            self.decide(receipt=valid_receipt(self.request)),
            _blocked("INITIALIZATION_STATE_CONFLICT"),
        )

    def test_unreadable_game_mode_does_not_authorize_a_new_request(self):
        result = request_decision(
            None, None, None, self.request, snapshot_frozen=True
        )
        self.assertEqual(result, _blocked("GAME_MODE_STATE_UNAVAILABLE"))


class InitializationRecoveryDecisionTests(unittest.TestCase):
    def setUp(self) -> None:
        self.request = valid_request()
        self.session = session_record(self.request)

    def recover(
        self,
        game_mode: dict[str, Any] | None = None,
        receipt: dict[str, Any] | None = None,
        *,
        game_id: str = "game_current",
    ) -> dict[str, Any]:
        return recovery_decision(
            game_mode if game_mode is not None else pending_game_mode(),
            receipt,
            self.session,
            current_game_id=game_id,
        )

    def test_pending_unknown_attempt_resumes_same_request_without_new_identity(self):
        self.session["initializationAttempt"]["status"] = "outcome_unknown"
        result = self.recover()
        self.assertEqual(result["decision"], "RESUME_SAME_REQUEST")

    def test_pending_session_without_attempt_needs_no_initialization_recovery(self):
        self.session["initializationAttempt"] = None
        self.assertEqual(self.recover()["decision"], "NO_ACTION")

    def test_pending_game_mode_with_runtime_link_but_no_receipt_fails_closed(self):
        self.session["status"] = "runtime_linked"
        self.session["runtimeLink"] = {"gameId": "game_current"}
        result = self.recover()
        self.assertEqual(result["decision"], "FAIL_CLOSED")
        self.assertEqual(result["reason"], "RUNTIME_LINK_WITHOUT_RECEIPT")

    def test_playable_receipt_repairs_session_left_submitting(self):
        result = self.recover(
            playable_game_mode(), valid_receipt(self.request)
        )
        self.assertEqual(result["decision"], "REPAIR_RUNTIME_LINK")

    def test_playable_receipt_repairs_runtime_link_copied_from_source_branch(self):
        self.session["status"] = "runtime_linked"
        self.session["initializationAttempt"]["status"] = "succeeded"
        self.session["runtimeLink"] = {"gameId": "game_source"}
        result = self.recover(
            playable_game_mode(), valid_receipt(self.request)
        )
        self.assertEqual(result["decision"], "REPAIR_RUNTIME_LINK")

    def test_matching_receipt_and_current_runtime_link_are_no_op(self):
        self.session["status"] = "runtime_linked"
        self.session["initializationAttempt"]["status"] = "succeeded"
        self.session["runtimeLink"] = {"gameId": "game_current"}
        result = self.recover(
            playable_game_mode(), valid_receipt(self.request)
        )
        self.assertEqual(result["decision"], "NO_OP_ALREADY_LINKED")

    def test_playable_state_with_receipt_digest_mismatch_fails_closed(self):
        receipt = valid_receipt(self.request)
        receipt["initialization"]["resolvedDigest"] = "sha256:" + "b" * 64
        result = self.recover(playable_game_mode(), receipt)
        self.assertEqual(result["decision"], "FAIL_CLOSED")
        self.assertEqual(result["reason"], "INITIALIZATION_RECEIPT_MISMATCH")

    def test_playable_state_without_receipt_fails_closed(self):
        result = self.recover(playable_game_mode(), None)
        self.assertEqual(result["decision"], "FAIL_CLOSED")
        self.assertEqual(
            result["reason"], "INITIALIZATION_RECEIPT_MISSING_OR_INVALID"
        )

    def test_unreadable_game_mode_waits_without_rewriting_session(self):
        result = recovery_decision(
            None, None, self.session, current_game_id="game_current"
        )
        self.assertEqual(result["decision"], "WAIT_FOR_GAME_MODE")

    def test_rejected_attempt_is_not_retried_or_replaced_automatically(self):
        self.session["initializationAttempt"]["status"] = "rejected"
        result = self.recover()
        self.assertEqual(result["decision"], "KEEP_REJECTED")


if __name__ == "__main__":
    unittest.main()
