"""Structural and test-only semantic regression tests for Resolved Opening Configuration v1.

These tests do not implement the runtime resolver or initialization adapter.
Cross-object compatibility and all authoritative checks remain server-side.
"""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_PATH = REPO_ROOT / "schemas" / "flyleaf-resolved-opening-configuration-v1.schema.json"
PROFILE_SCHEMA_PATH = (
    REPO_ROOT
    / "fixtures"
    / "ordinary-life"
    / "schema"
    / "flyleaf-life-simulation-sample-profile-v1.schema.json"
)

with SCHEMA_PATH.open("r", encoding="utf-8") as handle:
    SCHEMA: dict[str, Any] = json.load(handle)

with PROFILE_SCHEMA_PATH.open("r", encoding="utf-8") as handle:
    PROFILE_SCHEMA: dict[str, Any] = json.load(handle)


def structural_errors(instance: dict[str, Any]) -> list[str]:
    validator = Draft202012Validator(SCHEMA)
    return [error.message for error in validator.iter_errors(instance)]


def sample_profile_errors(instance: dict[str, Any]) -> list[str]:
    """Validate the Profile-specific projection using a test-only sample schema."""
    projection = {
        "profile": instance["profile"],
        "modules": instance["modules"],
        "initialConditions": instance["initialConditions"],
    }
    validator = Draft202012Validator(PROFILE_SCHEMA)
    return [error.message for error in validator.iter_errors(projection)]


def semantic_errors(instance: dict[str, Any]) -> list[str]:
    """Test-only semantic checks for constraints spanning multiple fields."""
    errors: list[str] = []
    enabled = set(instance["modules"]["enabled"])
    data_keys = set(instance["modules"]["data"])
    if enabled != data_keys:
        errors.append("MODULE_DATA_KEYS_MUST_MATCH_ENABLED")

    instantiated = {
        entity["localId"]: entity
        for entity in instance["entities"]["instantiate"]
    }
    referenced = {
        entity["localId"]: entity
        for entity in instance["entities"]["referenceOnly"]
    }
    all_entities = {**instantiated, **referenced}
    local_ids = [
        entity["localId"]
        for group in ("instantiate", "referenceOnly")
        for entity in instance["entities"][group]
    ]
    if len(local_ids) != len(set(local_ids)):
        errors.append("ENTITY_LOCAL_IDS_MUST_BE_GLOBALLY_UNIQUE")

    def walk(value: Any) -> None:
        if isinstance(value, dict):
            if "$entityRef" in value:
                local_id = value.get("$entityRef")
                target = all_entities.get(local_id) if isinstance(local_id, str) else None
                if target is None:
                    errors.append("ENTITY_REFERENCE_NOT_FOUND")
                    return
                expected_kind = value.get("expectedKind")
                if expected_kind is not None and target.get("kind") != expected_kind:
                    errors.append("ENTITY_REFERENCE_KIND_MISMATCH")
                scope = value.get("targetScope", "any")
                if scope == "instantiate" and local_id not in instantiated:
                    errors.append("ENTITY_REFERENCE_REQUIRES_INSTANTIATED_TARGET")
                elif scope not in ("any", "instantiate"):
                    errors.append("ENTITY_REFERENCE_SCOPE_INVALID")
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(instance["modules"]["data"])
    walk(instance["initialConditions"])
    for group in ("instantiate", "referenceOnly"):
        for entity in instance["entities"][group]:
            walk(entity["data"])
    return sorted(set(errors))


def target_adapter_contract(instance: dict[str, Any]) -> dict[str, Any] | None:
    return instance.get("target", {}).get("runtime", {}).get("adapterContract")


def compatibility_semantic_errors(
    instance: dict[str, Any],
    card: dict[str, Any],
    catalog: dict[str, Any],
    manifest: dict[str, Any],
    registered_provider: dict[str, Any],
    current_context: dict[str, Any],
) -> list[str]:
    """Test-only final compatibility checks using trusted fixture inputs.

    This is not the production compatibility resolver. The trusted provider
    record and current target context are supplied independently of the
    Resolved Opening Configuration payload.
    """
    errors: list[str] = []
    profile = instance["profile"]
    profile_key = (profile["id"], profile["version"])

    card_profile = next(
        (item for item in card.get("profiles", [])
         if (item["id"], item["version"]) == profile_key),
        None,
    )
    catalog_profile = next(
        (item for item in catalog.get("profiles", [])
         if (item["id"], item["version"]) == profile_key),
        None,
    )
    adapter_profile = next(
        (item for item in manifest.get("profiles", [])
         if (item["id"], item["version"]) == profile_key),
        None,
    )
    if card_profile is None:
        errors.append("PROFILE_NOT_DECLARED_BY_CARD")
    if catalog_profile is None:
        errors.append("PROFILE_NOT_IN_CATALOG")
    if adapter_profile is None:
        errors.append("PROFILE_NOT_SUPPORTED_BY_ADAPTER")

    if not registered_provider.get("registered", False):
        errors.append("ADAPTER_PROVIDER_UNAVAILABLE")
    elif (
        registered_provider.get("providerKey") != manifest.get("providerKey")
        or registered_provider.get("runtime") != manifest.get("runtime")
        or card.get("runtime", {}).get("providerKey") != registered_provider.get("providerKey")
        or card.get("runtime", {}).get("kind") != registered_provider.get("runtime")
    ):
        errors.append("RUNTIME_PROVIDER_MISMATCH")

    if (
        card.get("runtime", {}).get("adapterContract") != manifest.get("adapterContract")
        or target_adapter_contract(instance) != manifest.get("adapterContract")
    ):
        errors.append("ADAPTER_CONTRACT_UNSUPPORTED")

    if card_profile is not None and catalog_profile is not None and adapter_profile is not None:
        initializations = [
            card_profile.get("initialization"),
            catalog_profile.get("initialization"),
            adapter_profile.get("initialization"),
        ]
        if not (initializations[0] == initializations[1] == initializations[2]):
            errors.append("OPENING_CONTRACT_UNSUPPORTED")
        if (
            initializations[0] != {
                "contractId": instance["contract"]["id"],
                "contractVersion": instance["contract"]["version"],
            }
        ):
            errors.append("RESOLVED_CONTRACT_MISMATCH")

        required = set(catalog_profile.get("requiredModules", []))
        optional = set(catalog_profile.get("optionalModules", []))
        card_modules = set(card_profile.get("modules", []))
        adapter_modules = set(adapter_profile.get("modules", []))
        enabled = set(instance["modules"]["enabled"])

        if not required.issubset(enabled):
            errors.append("REQUIRED_MODULE_NOT_ENABLED")
        if not enabled.issubset(card_modules):
            errors.append("MODULE_NOT_DECLARED_BY_CARD")
        if not enabled.issubset(required | optional):
            errors.append("MODULE_NOT_IN_PROFILE")
        if not enabled.issubset(adapter_modules):
            errors.append("MODULE_NOT_IMPLEMENTED_BY_ADAPTER")
        if not (required | optional).issuperset(enabled):
            errors.append("MODULE_NOT_ALLOWED_BY_CATALOG")

    target = instance["target"]
    if target.get("cardId") != current_context.get("cardId"):
        errors.append("CARD_CONTEXT_CHANGED")
    if target.get("cardRevision") != current_context.get("cardRevision"):
        errors.append("CARD_REVISION_CHANGED")
    if (
        target.get("runtime", {}).get("providerKey") != registered_provider.get("providerKey")
        or target.get("runtime", {}).get("kind") != registered_provider.get("runtime")
    ):
        errors.append("RUNTIME_PROVIDER_MISMATCH")
    if (
        target.get("compatibility", {}).get("catalogVersion") != catalog.get("catalogVersion")
        or target.get("compatibility", {}).get("manifestVersion") != manifest.get("manifestVersion")
    ):
        errors.append("COMPATIBILITY_CONTEXT_CHANGED")

    return sorted(set(errors))


def compatibility_inputs() -> tuple[dict[str, Any], dict[str, Any], dict[str, Any], dict[str, Any], dict[str, Any]]:
    initialization = {
        "contractId": "flyleaf.opening-config",
        "contractVersion": 1,
    }
    provider_key = "flyleaf-program:life-simulation"
    card = {
        "schemaVersion": 1,
        "kind": "program-driven-card",
        "runtime": {
            "kind": "dsh-game-mode",
            "providerKey": provider_key,
            "adapterContract": {"id": "flyleaf.runtime-adapter", "version": 1},
        },
        "profiles": [{
            "id": "life-simulation",
            "version": "1.0.0",
            "modules": ["world-state", "character-state", "relationship"],
            "initialization": dict(initialization),
        }],
    }
    catalog = {
        "schemaVersion": 1,
        "catalogId": "flyleaf.profile-catalog",
        "catalogVersion": "1.0.0",
        "profiles": [{
            "id": "life-simulation",
            "version": "1.0.0",
            "requiredModules": ["world-state", "character-state"],
            "optionalModules": ["relationship", "economy"],
            "initialization": dict(initialization),
        }],
    }
    manifest = {
        "schemaVersion": 1,
        "manifestId": "flyleaf.adapter-capabilities",
        "manifestVersion": "1.0.0",
        "runtime": "dsh-game-mode",
        "providerKey": provider_key,
        "adapterContract": {"id": "flyleaf.runtime-adapter", "version": 1},
        "profiles": [{
            "id": "life-simulation",
            "version": "1.0.0",
            "modules": ["world-state", "character-state", "relationship"],
            "initialization": dict(initialization),
        }],
    }
    provider = {
        "registered": True,
        "runtime": "dsh-game-mode",
        "providerKey": provider_key,
    }
    context = {
        "cardId": "dsh-card-id",
        "cardRevision": "opaque-host-revision",
    }
    return card, catalog, manifest, provider, context


def valid_config() -> dict[str, Any]:
    return {
        "contract": {
            "id": "flyleaf.opening-config",
            "version": 1,
        },
        "openingSession": {
            "openingSessionId": "os_example",
            "draftId": "draft_example",
            "draftRevision": 8,
        },
        "target": {
            "cardId": "dsh-card-id",
            "cardRevision": "opaque-host-revision",
            "cardFingerprint": "sha256:" + ("a" * 64),
            "runtime": {
                "kind": "dsh-game-mode",
                "providerKey": "flyleaf-program:life-simulation",
                "gameModeVersion": 1,
                "adapterContract": {
                    "id": "flyleaf.runtime-adapter",
                    "version": 1,
                },
            },
            "compatibility": {
                "catalogVersion": "1.0.0",
                "manifestVersion": "1.0.0",
                "capabilitySchemaVersion": 1,
            },
        },
        "profile": {
            "id": "life-simulation",
            "version": "1.0.0",
        },
        "modules": {
            "enabled": ["world-state", "character-state", "relationship"],
            "data": {
                "world-state": {},
                "character-state": {},
                "relationship": {},
            },
        },
        "entities": {
            "instantiate": [
                {
                    "localId": "player-character",
                    "kind": "person",
                    "schemaVersion": 1,
                    "data": {"role": "player"},
                }
            ],
            "referenceOnly": [
                {
                    "localId": "mentioned-person",
                    "kind": "person",
                    "schemaVersion": 1,
                    "data": {"role": "background"},
                }
            ],
        },
        "initialConditions": {
            "time": {"day": 1, "hour": 8},
            "openingMood": "calm",
        },
        "custom": {
            "textReferences": [],
            "structuredReferences": [],
        },
        "sources": [
            {
                "sourceId": "source-worldbook-1",
                "kind": "dsh-worldbook-result",
                "revision": 12,
                "payloadDigest": "sha256:" + ("b" * 64),
                "entryRefs": [{"entryId": "entry-1"}],
            }
        ],
    }


class ResolvedOpeningConfigurationSemanticTests(unittest.TestCase):
    def setUp(self) -> None:
        self.config = valid_config()
        (
            self.card,
            self.catalog,
            self.manifest,
            self.provider,
            self.context,
        ) = compatibility_inputs()

    def validate(self) -> list[str]:
        return compatibility_semantic_errors(
            self.config,
            self.card,
            self.catalog,
            self.manifest,
            self.provider,
            self.context,
        )

    def test_valid_configuration_matches_trusted_card_catalog_manifest_and_provider(self):
        self.assertEqual(self.validate(), [])

    def test_profile_must_be_declared_by_target_card(self):
        self.card["profiles"].clear()
        self.assertIn("PROFILE_NOT_DECLARED_BY_CARD", self.validate())

    def test_profile_must_exist_in_trusted_catalog(self):
        self.catalog["profiles"].clear()
        self.assertIn("PROFILE_NOT_IN_CATALOG", self.validate())

    def test_profile_must_be_supported_by_registered_adapter_manifest(self):
        self.manifest["profiles"].clear()
        self.assertIn("PROFILE_NOT_SUPPORTED_BY_ADAPTER", self.validate())

    def test_provider_must_be_actually_registered(self):
        self.provider["registered"] = False
        self.assertIn("ADAPTER_PROVIDER_UNAVAILABLE", self.validate())

    def test_provider_registration_identity_must_match_manifest(self):
        self.provider["providerKey"] = "other-plugin:other-mode"
        self.assertIn("RUNTIME_PROVIDER_MISMATCH", self.validate())

    def test_card_runtime_identity_must_match_registered_provider(self):
        self.card["runtime"]["providerKey"] = "other-plugin:other-mode"
        self.assertIn("RUNTIME_PROVIDER_MISMATCH", self.validate())

    def test_card_and_configuration_adapter_contracts_must_match_manifest(self):
        self.config["target"]["runtime"]["adapterContract"]["version"] = 2
        self.assertIn("ADAPTER_CONTRACT_UNSUPPORTED", self.validate())

        self.config["target"]["runtime"]["adapterContract"]["version"] = 1
        self.card["runtime"]["adapterContract"]["version"] = 2
        self.assertIn("ADAPTER_CONTRACT_UNSUPPORTED", self.validate())

    def test_card_revision_must_match_current_host_context(self):
        self.context["cardRevision"] = "new-revision"
        self.assertIn("CARD_REVISION_CHANGED", self.validate())

    def test_card_identity_must_match_current_host_context(self):
        self.context["cardId"] = "different-card"
        self.assertIn("CARD_CONTEXT_CHANGED", self.validate())

    def test_catalog_or_manifest_version_change_invalidates_snapshot(self):
        self.catalog["catalogVersion"] = "1.0.1"
        self.assertIn("COMPATIBILITY_CONTEXT_CHANGED", self.validate())

    def test_required_modules_must_be_enabled(self):
        self.config["modules"]["enabled"].remove("world-state")
        del self.config["modules"]["data"]["world-state"]
        self.assertIn("REQUIRED_MODULE_NOT_ENABLED", self.validate())

    def test_enabled_module_must_be_declared_by_card(self):
        self.card["profiles"][0]["modules"].remove("relationship")
        self.assertIn("MODULE_NOT_DECLARED_BY_CARD", self.validate())

    def test_enabled_module_must_be_defined_by_profile_catalog(self):
        self.config["modules"]["enabled"].append("forum")
        self.config["modules"]["data"]["forum"] = {}
        self.assertIn("MODULE_NOT_IN_PROFILE", self.validate())

    def test_enabled_module_must_be_implemented_by_adapter(self):
        self.manifest["profiles"][0]["modules"].remove("relationship")
        self.assertIn("MODULE_NOT_IMPLEMENTED_BY_ADAPTER", self.validate())

    def test_initialization_contract_must_match_all_three_trusted_sources(self):
        self.manifest["profiles"][0]["initialization"]["contractVersion"] = 2
        self.assertIn("OPENING_CONTRACT_UNSUPPORTED", self.validate())

    def test_configuration_contract_must_match_selected_profile_contract(self):
        self.config["contract"]["version"] = 2
        self.assertIn("RESOLVED_CONTRACT_MISMATCH", self.validate())

    def test_valid_local_entity_reference_resolves_to_expected_kind(self):
        self.config["initialConditions"]["startingActor"] = {
            "$entityRef": "player-character",
            "expectedKind": "person",
            "targetScope": "instantiate",
        }
        self.assertEqual(semantic_errors(self.config), [])

    def test_entity_reference_to_missing_local_id_is_rejected(self):
        self.config["initialConditions"]["startingActor"] = {
            "$entityRef": "unknown-person",
            "expectedKind": "person",
        }
        self.assertIn("ENTITY_REFERENCE_NOT_FOUND", semantic_errors(self.config))

    def test_entity_reference_expected_kind_must_match(self):
        self.config["initialConditions"]["startingActor"] = {
            "$entityRef": "player-character",
            "expectedKind": "place",
        }
        self.assertIn("ENTITY_REFERENCE_KIND_MISMATCH", semantic_errors(self.config))

    def test_required_instantiated_reference_cannot_target_reference_only_entity(self):
        self.config["initialConditions"]["mentionedPerson"] = {
            "$entityRef": "mentioned-person",
            "expectedKind": "person",
            "targetScope": "instantiate",
        }
        self.assertIn(
            "ENTITY_REFERENCE_REQUIRES_INSTANTIATED_TARGET",
            semantic_errors(self.config),
        )

    def test_reference_only_target_is_allowed_when_scope_is_any(self):
        self.config["initialConditions"]["mentionedPerson"] = {
            "$entityRef": "mentioned-person",
            "expectedKind": "person",
            "targetScope": "any",
        }
        self.assertEqual(semantic_errors(self.config), [])

    def test_nested_module_and_entity_payload_references_are_scanned(self):
        self.config["modules"]["data"]["relationship"] = {
            "members": [{"$entityRef": "player-character", "expectedKind": "person"}]
        }
        self.config["entities"]["instantiate"][0]["data"]["mentioned"] = {
            "$entityRef": "mentioned-person",
            "targetScope": "any",
        }
        self.assertEqual(semantic_errors(self.config), [])

    def test_unknown_entity_reference_scope_is_rejected(self):
        self.config["initialConditions"]["startingActor"] = {
            "$entityRef": "player-character",
            "targetScope": "future-scope",
        }
        self.assertIn("ENTITY_REFERENCE_SCOPE_INVALID", semantic_errors(self.config))


class ResolvedOpeningConfigurationSchemaTests(unittest.TestCase):
    def setUp(self) -> None:
        self.config = valid_config()

    def test_schema_is_valid_draft_2020_12(self):
        Draft202012Validator.check_schema(SCHEMA)

    def test_valid_configuration_passes_structure_and_semantic_checks(self):
        self.assertEqual(structural_errors(self.config), [])
        self.assertEqual(semantic_errors(self.config), [])

    def test_missing_required_top_level_field_is_rejected(self):
        del self.config["profile"]
        self.assertTrue(structural_errors(self.config))

    def test_unknown_top_level_field_is_rejected(self):
        self.config["untrustedRuntimeId"] = "person_123"
        self.assertTrue(structural_errors(self.config))

    def test_contract_id_is_fixed(self):
        self.config["contract"]["id"] = "other.opening-config"
        self.assertTrue(structural_errors(self.config))

    def test_contract_version_is_fixed(self):
        self.config["contract"]["version"] = 2
        self.assertTrue(structural_errors(self.config))

    def test_draft_revision_must_be_positive(self):
        self.config["openingSession"]["draftRevision"] = 0
        self.assertTrue(structural_errors(self.config))

    def test_target_card_revision_accepts_opaque_string(self):
        self.config["target"]["cardRevision"] = "host-revision-v2"
        self.assertEqual(structural_errors(self.config), [])

    def test_target_card_revision_accepts_nonnegative_integer(self):
        self.config["target"]["cardRevision"] = 7
        self.assertEqual(structural_errors(self.config), [])

    def test_target_card_revision_rejects_arbitrary_object(self):
        self.config["target"]["cardRevision"] = {"revision": 7}
        self.assertTrue(structural_errors(self.config))

    def test_profile_version_requires_semver(self):
        self.config["profile"]["version"] = "v1"
        self.assertTrue(structural_errors(self.config))

    def test_runtime_kind_must_be_dsh_game_mode_in_v1(self):
        self.config["target"]["runtime"]["kind"] = "other-runtime"
        self.assertTrue(structural_errors(self.config))

    def test_enabled_modules_cannot_be_empty(self):
        self.config["modules"]["enabled"] = []
        self.config["modules"]["data"] = {}
        self.assertTrue(structural_errors(self.config))

    def test_enabled_modules_must_be_unique(self):
        self.config["modules"]["enabled"].append("world-state")
        self.assertTrue(structural_errors(self.config))

    def test_module_configuration_values_must_be_objects(self):
        self.config["modules"]["data"]["character"] = "not-an-object"
        self.assertTrue(structural_errors(self.config))

    def test_module_data_keys_must_exactly_match_enabled_modules(self):
        self.config["modules"]["data"]["economy"] = {}
        self.assertEqual(structural_errors(self.config), [])
        self.assertEqual(
            semantic_errors(self.config),
            ["MODULE_DATA_KEYS_MUST_MATCH_ENABLED"],
        )

    def test_missing_module_data_entry_is_detected_semantically(self):
        del self.config["modules"]["data"]["relationship"]
        self.assertEqual(structural_errors(self.config), [])
        self.assertIn(
            "MODULE_DATA_KEYS_MUST_MATCH_ENABLED",
            semantic_errors(self.config),
        )

    def test_entity_local_ids_must_be_unique_across_both_entity_groups(self):
        self.config["entities"]["referenceOnly"][0]["localId"] = "player-character"
        self.assertEqual(structural_errors(self.config), [])
        self.assertIn(
            "ENTITY_LOCAL_IDS_MUST_BE_GLOBALLY_UNIQUE",
            semantic_errors(self.config),
        )

    def test_runtime_entity_ids_are_not_accepted_in_configuration(self):
        self.config["entities"]["instantiate"][0]["runtimeEntityId"] = "person_123"
        self.assertTrue(structural_errors(self.config))

    def test_source_digest_must_use_sha256_hex(self):
        self.config["sources"][0]["payloadDigest"] = "sha256:not-a-digest"
        self.assertTrue(structural_errors(self.config))

    def test_source_evidence_requires_source_identity_and_kind(self):
        del self.config["sources"][0]["sourceId"]
        self.assertTrue(structural_errors(self.config))


    def test_sample_profile_schema_is_valid_draft_2020_12(self):
        Draft202012Validator.check_schema(PROFILE_SCHEMA)

    def test_valid_configuration_passes_sample_profile_schema(self):
        self.assertEqual(sample_profile_errors(self.config), [])

    def test_sample_profile_id_must_match_exactly(self):
        self.config["profile"]["id"] = "other-profile"
        self.assertTrue(sample_profile_errors(self.config))

    def test_sample_profile_version_must_match_exactly(self):
        self.config["profile"]["version"] = "1.1.0"
        self.assertTrue(sample_profile_errors(self.config))

    def test_sample_profile_rejects_unknown_enabled_module(self):
        self.config["modules"]["enabled"].append("forum")
        self.config["modules"]["data"]["forum"] = {}
        self.assertTrue(sample_profile_errors(self.config))

    def test_sample_profile_requires_world_state_module(self):
        self.config["modules"]["enabled"].remove("world-state")
        del self.config["modules"]["data"]["world-state"]
        self.assertTrue(sample_profile_errors(self.config))

    def test_sample_profile_requires_character_state_module(self):
        self.config["modules"]["enabled"].remove("character-state")
        del self.config["modules"]["data"]["character-state"]
        self.assertTrue(sample_profile_errors(self.config))

    def test_sample_profile_allows_optional_modules_to_be_omitted(self):
        self.config["modules"]["enabled"] = ["world-state", "character-state"]
        self.config["modules"]["data"] = {
            "world-state": {},
            "character-state": {},
        }
        self.assertEqual(sample_profile_errors(self.config), [])

    def test_sample_profile_rejects_unknown_module_data_key(self):
        self.config["modules"]["data"]["forum"] = {}
        self.assertTrue(sample_profile_errors(self.config))

if __name__ == "__main__":
    unittest.main()
