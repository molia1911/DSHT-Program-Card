"""Executable reference tests for Flyleaf capability-contract v1.

The resolver below is intentionally test-only. It is not production plugin
code and must not be imported by a runtime implementation.
"""
from __future__ import annotations

import json
import unittest
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIR = REPO_ROOT / "schemas"
SCHEMA_FILES = {
    "card": SCHEMA_DIR / "flyleaf-workbench-capability-v1.schema.json",
    "catalog": SCHEMA_DIR / "flyleaf-profile-catalog-v1.schema.json",
    "manifest": SCHEMA_DIR / "flyleaf-adapter-capability-manifest-v1.schema.json",
}


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


SCHEMAS = {name: load_json(path) for name, path in SCHEMA_FILES.items()}


def _schema_errors(instance: dict[str, Any], schema_name: str) -> list[str]:
    validator = Draft202012Validator(SCHEMAS[schema_name])
    return [error.message for error in validator.iter_errors(instance)]


def _duplicate(values: list[Any]) -> bool:
    return len(values) != len(set(values))


def _profile_key(profile: dict[str, Any]) -> tuple[str, str]:
    return profile["id"], profile["version"]


def resolve_reference(
    card: dict[str, Any],
    catalog: dict[str, Any],
    manifest: dict[str, Any],
    registered_provider: dict[str, Any],
    *,
    card_id: str,
    card_revision: str,
) -> dict[str, Any]:
    """Evaluate the documented v1 compatibility rules for automated tests."""
    fatal: list[str] = []
    # A future declaration schema is a compatibility-version error, not a
    # malformed v1 declaration. Check before applying the v1 schema.
    if isinstance(card.get("schemaVersion"), int) and card["schemaVersion"] > 1:
        fatal.append("CARD_CAPABILITY_SCHEMA_UNSUPPORTED")
    elif _schema_errors(card, "card"):
        fatal.append("CARD_CAPABILITY_INVALID")
    if _schema_errors(catalog, "catalog"):
        fatal.append("PROFILE_CATALOG_INVALID")
    if _schema_errors(manifest, "manifest"):
        fatal.append("ADAPTER_MANIFEST_INVALID")
    if fatal:
        return {
            "valid": False,
            "fatal_errors": sorted(set(fatal)),
            "profiles": {},
            "snapshot": None,
        }

    card_profiles = card["profiles"]
    catalog_profiles = catalog["profiles"]
    manifest_profiles = manifest["profiles"]

    # Card Declaration Profile IDs are unique across the whole declaration.
    if _duplicate([profile["id"] for profile in card_profiles]):
        fatal.append("CARD_CAPABILITY_INVALID")

    catalog_keys = [_profile_key(profile) for profile in catalog_profiles]
    if _duplicate(catalog_keys):
        fatal.append("PROFILE_CATALOG_INVALID")
    for profile in catalog_profiles:
        if set(profile["requiredModules"]) & set(profile["optionalModules"]):
            fatal.append("PROFILE_CATALOG_INVALID")
            break

    manifest_keys = [_profile_key(profile) for profile in manifest_profiles]
    if _duplicate(manifest_keys):
        fatal.append("ADAPTER_MANIFEST_INVALID")

    # Manifest trust is supplied by the actual provider-registration record.
    if not registered_provider.get("registered", False):
        fatal.append("ADAPTER_PROVIDER_UNAVAILABLE")
    elif (
        registered_provider.get("providerKey") != manifest["providerKey"]
        or registered_provider.get("runtime") != manifest["runtime"]
        or card["runtime"]["providerKey"] != registered_provider.get("providerKey")
        or card["runtime"]["kind"] != registered_provider.get("runtime")
    ):
        fatal.append("RUNTIME_PROVIDER_MISMATCH")

    if card["runtime"]["adapterContract"] != manifest["adapterContract"]:
        fatal.append("ADAPTER_CONTRACT_UNSUPPORTED")

    if fatal:
        return {
            "valid": False,
            "fatal_errors": sorted(set(fatal)),
            "profiles": {},
            "snapshot": None,
        }

    catalog_by_key = {_profile_key(profile): profile for profile in catalog_profiles}
    manifest_by_key = {_profile_key(profile): profile for profile in manifest_profiles}
    results: dict[str, Any] = {}

    for card_profile in card_profiles:
        profile_id = card_profile["id"]
        key = _profile_key(card_profile)
        errors: list[str] = []
        diagnostics: list[str] = []
        catalog_profile = catalog_by_key.get(key)
        adapter_profile = manifest_by_key.get(key)

        if catalog_profile is None:
            if any(profile["id"] == profile_id for profile in catalog_profiles):
                errors.append("PROFILE_VERSION_UNSUPPORTED")
            else:
                errors.append("PROFILE_NOT_IN_CATALOG")
        if adapter_profile is None:
            errors.append("PROFILE_NOT_SUPPORTED_BY_ADAPTER")

        available_modules: set[str] = set()
        available_optional: set[str] = set()
        if catalog_profile is not None and adapter_profile is not None:
            if not (
                card_profile["initialization"]
                == catalog_profile["initialization"]
                == adapter_profile["initialization"]
            ):
                errors.append("OPENING_CONTRACT_UNSUPPORTED")

            required = set(catalog_profile["requiredModules"])
            optional = set(catalog_profile["optionalModules"])
            card_modules = set(card_profile["modules"])
            adapter_modules = set(adapter_profile["modules"])

            if not required.issubset(card_modules) or not required.issubset(adapter_modules):
                errors.append("REQUIRED_MODULE_UNAVAILABLE")

            available_optional = optional & card_modules & adapter_modules
            available_modules = required | available_optional
            for module in sorted(card_modules - required - optional):
                diagnostics.append(f"MODULE_UNSUPPORTED_OR_UNUSED:{module}")

        results[profile_id] = {
            "profile_id": profile_id,
            "version": card_profile["version"],
            "available": not errors,
            "reason_codes": errors,
            "modules": sorted(available_modules) if not errors else [],
            "optional_modules": sorted(available_optional) if not errors else [],
            "diagnostics": diagnostics,
        }

    snapshot = {
        "cardId": card_id,
        "cardRevision": card_revision,
        "catalogVersion": catalog["catalogVersion"],
        "manifestVersion": manifest["manifestVersion"],
        "providerKey": registered_provider["providerKey"],
        "computedAt": datetime.now(timezone.utc).isoformat(),
    }
    return {
        "valid": any(profile["available"] for profile in results.values()),
        "fatal_errors": [],
        "profiles": results,
        "snapshot": snapshot,
    }


def is_game_mode_available_for_new_game(result: dict[str, Any]) -> bool:
    """The DSH list filter is true only when at least one Profile is eligible."""
    return bool(result.get("valid")) and bool(get_selectable_profiles(result))


def get_selectable_profiles(result: dict[str, Any]) -> list[dict[str, Any]]:
    """Return eligible choices for the opening UI without choosing one."""
    if not result.get("valid"):
        return []
    return [
        profile
        for profile in result.get("profiles", {}).values()
        if profile.get("available")
    ]


def get_selected_profile(
    result: dict[str, Any], selected_profile_id: str
) -> dict[str, Any]:
    """Resolve a player's choice without confusing an undeclared Profile."""
    profile = result.get("profiles", {}).get(selected_profile_id)
    if profile is None:
        return {"available": False, "reason_codes": ["PROFILE_NOT_DECLARED"]}
    return profile


def compatibility_snapshot_reason(
    result: dict[str, Any], current_snapshot: dict[str, str]
) -> str | None:
    """Return the documented reason when a compatibility snapshot is stale."""
    snapshot = result.get("snapshot")
    if not result.get("valid") or not isinstance(snapshot, dict):
        return "CARD_CAPABILITY_INVALID"
    if snapshot.get("cardId") != current_snapshot.get("cardId"):
        return "CARD_CONTEXT_CHANGED"
    if snapshot.get("cardRevision") != current_snapshot.get("cardRevision"):
        return "CARD_REVISION_CHANGED"
    context_fields = ("catalogVersion", "manifestVersion", "providerKey")
    if any(snapshot.get(field) != current_snapshot.get(field) for field in context_fields):
        return "COMPATIBILITY_CONTEXT_CHANGED"
    return None


def is_compatibility_result_current(
    result: dict[str, Any], current_snapshot: dict[str, str]
) -> bool:
    """Reject stale compatibility results before initialization is committed."""
    return compatibility_snapshot_reason(result, current_snapshot) is None


def card_profile(
    profile_id: str = "life-simulation",
    version: str = "1.0.0",
    modules: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "id": profile_id,
        "version": version,
        "modules": list(modules if modules is not None else [
            "world-state", "character-state", "relationship"
        ]),
        "initialization": {
            "contractId": "flyleaf.opening-config",
            "contractVersion": 1,
        },
    }


def base_card() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "kind": "program-driven-card",
        "profiles": [card_profile()],
        "runtime": {
            "kind": "dsh-game-mode",
            "providerKey": "flyleaf-program:life-simulation",
            "adapterContract": {"id": "flyleaf.runtime-adapter", "version": 1},
        },
    }


def base_catalog() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "catalogId": "flyleaf.profile-catalog",
        "catalogVersion": "1.0.0",
        "profiles": [{
            "id": "life-simulation",
            "version": "1.0.0",
            "requiredModules": ["world-state", "character-state"],
            "optionalModules": ["relationship", "economy"],
            "initialization": {
                "contractId": "flyleaf.opening-config",
                "contractVersion": 1,
            },
        }],
    }


def base_manifest() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "manifestId": "flyleaf.adapter-capabilities",
        "manifestVersion": "1.0.0",
        "runtime": "dsh-game-mode",
        "providerKey": "flyleaf-program:life-simulation",
        "adapterContract": {"id": "flyleaf.runtime-adapter", "version": 1},
        "profiles": [{
            "id": "life-simulation",
            "version": "1.0.0",
            "modules": ["world-state", "character-state", "relationship"],
            "initialization": {
                "contractId": "flyleaf.opening-config",
                "contractVersion": 1,
            },
        }],
    }


def registered_provider() -> dict[str, Any]:
    return {
        "registered": True,
        "runtime": "dsh-game-mode",
        "providerKey": "flyleaf-program:life-simulation",
    }


class CapabilityContractTests(unittest.TestCase):
    def setUp(self) -> None:
        self.card = base_card()
        self.catalog = base_catalog()
        self.manifest = base_manifest()
        self.provider = registered_provider()

    def resolve(self) -> dict[str, Any]:
        return resolve_reference(
            self.card, self.catalog, self.manifest, self.provider,
            card_id="card-123", card_revision="rev-7",
        )

    def test_all_three_schemas_are_valid_draft_2020_12_schemas(self):
        for schema in SCHEMAS.values():
            Draft202012Validator.check_schema(schema)

    def test_valid_profile_and_optional_modules_use_three_way_intersection(self):
        self.manifest["profiles"][0]["modules"] = [
            "world-state", "character-state", "economy"
        ]
        self.card["profiles"][0]["modules"].append("economy")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertEqual(profile["modules"], [
            "character-state", "economy", "world-state"
        ])
        self.assertEqual(profile["optional_modules"], ["economy"])

    def test_unknown_card_module_is_diagnosed_but_never_granted(self):
        self.card["profiles"][0]["modules"].append("future-module")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertNotIn("future-module", profile["modules"])
        self.assertIn(
            "MODULE_UNSUPPORTED_OR_UNUSED:future-module", profile["diagnostics"]
        )

    def test_duplicate_card_profile_id_invalidates_whole_declaration(self):
        self.card["profiles"].append(card_profile("life-simulation", "2.0.0"))
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("CARD_CAPABILITY_INVALID", result["fatal_errors"])

    def test_duplicate_catalog_id_and_version_invalidates_catalog(self):
        self.catalog["profiles"].append(dict(self.catalog["profiles"][0]))
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("PROFILE_CATALOG_INVALID", result["fatal_errors"])

    def test_catalog_allows_same_profile_id_with_a_different_version(self):
        newer = dict(self.catalog["profiles"][0])
        newer["version"] = "2.0.0"
        self.catalog["profiles"].append(newer)
        result = self.resolve()
        self.assertTrue(result["profiles"]["life-simulation"]["available"])
        self.assertFalse(result["fatal_errors"])

    def test_catalog_required_optional_overlap_invalidates_catalog(self):
        self.catalog["profiles"][0]["optionalModules"].append("world-state")
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("PROFILE_CATALOG_INVALID", result["fatal_errors"])

    def test_duplicate_manifest_profile_version_invalidates_manifest(self):
        self.manifest["profiles"].append(dict(self.manifest["profiles"][0]))
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("ADAPTER_MANIFEST_INVALID", result["fatal_errors"])

    def test_unregistered_provider_blocks_every_profile(self):
        self.provider["registered"] = False
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("ADAPTER_PROVIDER_UNAVAILABLE", result["fatal_errors"])

    def test_provider_identity_mismatch_blocks_every_profile(self):
        self.provider["providerKey"] = "other-plugin:other-mode"
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("RUNTIME_PROVIDER_MISMATCH", result["fatal_errors"])

    def test_adapter_contract_mismatch_blocks_every_profile(self):
        self.card["runtime"]["adapterContract"]["version"] = 2
        result = self.resolve()
        self.assertFalse(result["valid"])
        self.assertIn("ADAPTER_CONTRACT_UNSUPPORTED", result["fatal_errors"])

    def test_unsupported_profile_version_only_disables_that_profile(self):
        self.card["profiles"].append(
            card_profile("sandbox", "1.0.0", ["character-state"])
        )
        self.catalog["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "requiredModules": ["character-state"], "optionalModules": [],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        self.manifest["profiles"].append({
            "id": "sandbox", "version": "2.0.0",
            "modules": ["character-state"],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        result = self.resolve()
        self.assertTrue(result["profiles"]["life-simulation"]["available"])
        self.assertFalse(result["profiles"]["sandbox"]["available"])
        self.assertIn(
            "PROFILE_NOT_SUPPORTED_BY_ADAPTER",
            result["profiles"]["sandbox"]["reason_codes"],
        )

    def test_missing_required_card_module_only_disables_its_profile(self):
        self.card["profiles"][0]["modules"].remove("world-state")
        self.card["profiles"].append(
            card_profile("sandbox", modules=["character-state"])
        )
        self.catalog["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "requiredModules": ["character-state"], "optionalModules": [],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        self.manifest["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "modules": ["character-state"],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        result = self.resolve()
        self.assertFalse(result["profiles"]["life-simulation"]["available"])
        self.assertIn(
            "REQUIRED_MODULE_UNAVAILABLE",
            result["profiles"]["life-simulation"]["reason_codes"],
        )
        self.assertTrue(result["profiles"]["sandbox"]["available"])

    def test_missing_required_adapter_module_only_disables_that_profile(self):
        self.manifest["profiles"][0]["modules"].remove("world-state")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertFalse(profile["available"])
        self.assertIn("REQUIRED_MODULE_UNAVAILABLE", profile["reason_codes"])

    def test_optional_module_missing_from_adapter_is_not_opened(self):
        self.manifest["profiles"][0]["modules"].remove("relationship")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertNotIn("relationship", profile["modules"])

    def test_initialization_contract_mismatch_only_disables_that_profile(self):
        self.card["profiles"].append(
            card_profile("sandbox", modules=["character-state"])
        )
        self.catalog["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "requiredModules": ["character-state"], "optionalModules": [],
            "initialization": {
                "contractId": "other.contract", "contractVersion": 1
            },
        })
        self.manifest["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "modules": ["character-state"],
            "initialization": {
                "contractId": "other.contract", "contractVersion": 1
            },
        })
        result = self.resolve()
        self.assertTrue(result["profiles"]["life-simulation"]["available"])
        self.assertFalse(result["profiles"]["sandbox"]["available"])
        self.assertIn(
            "OPENING_CONTRACT_UNSUPPORTED",
            result["profiles"]["sandbox"]["reason_codes"],
        )

    def test_catalog_schema_rejects_missing_catalog_version(self):
        del self.catalog["catalogVersion"]
        result = self.resolve()
        self.assertIn("PROFILE_CATALOG_INVALID", result["fatal_errors"])

    def test_catalog_schema_rejects_duplicate_module_items(self):
        self.catalog["profiles"][0]["requiredModules"].append("world-state")
        result = self.resolve()
        self.assertIn("PROFILE_CATALOG_INVALID", result["fatal_errors"])

    def test_manifest_schema_rejects_missing_provider_key(self):
        del self.manifest["providerKey"]
        result = self.resolve()
        self.assertIn("ADAPTER_MANIFEST_INVALID", result["fatal_errors"])

    def test_manifest_schema_rejects_duplicate_module_items(self):
        self.manifest["profiles"][0]["modules"].append("world-state")
        result = self.resolve()
        self.assertIn("ADAPTER_MANIFEST_INVALID", result["fatal_errors"])

    def test_future_schema_version_has_a_distinct_reason_code(self):
        self.card["schemaVersion"] = 2
        result = self.resolve()
        self.assertIn(
            "CARD_CAPABILITY_SCHEMA_UNSUPPORTED", result["fatal_errors"]
        )

    def test_catalog_allows_required_modules_to_be_empty_when_optional_modules_exist(self):
        self.catalog["profiles"][0]["requiredModules"] = []
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertEqual(profile["modules"], ["relationship"])

    def test_catalog_rejects_profile_with_no_required_or_optional_modules(self):
        self.catalog["profiles"][0]["requiredModules"] = []
        self.catalog["profiles"][0]["optionalModules"] = []
        result = self.resolve()
        self.assertIn("PROFILE_CATALOG_INVALID", result["fatal_errors"])

    def test_manifest_rejects_profile_with_no_modules(self):
        self.manifest["profiles"][0]["modules"] = []
        result = self.resolve()
        self.assertIn("ADAPTER_MANIFEST_INVALID", result["fatal_errors"])

    def test_unsupported_catalog_profile_version_has_precise_reason(self):
        self.card["profiles"][0]["version"] = "2.0.0"
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertFalse(profile["available"])
        self.assertIn("PROFILE_VERSION_UNSUPPORTED", profile["reason_codes"])

    def test_profile_absent_from_catalog_has_distinct_reason(self):
        self.card["profiles"][0]["id"] = "unknown-profile"
        profile = self.resolve()["profiles"]["unknown-profile"]
        self.assertIn("PROFILE_NOT_IN_CATALOG", profile["reason_codes"])

    def test_profile_absent_from_manifest_is_not_supported_by_adapter(self):
        self.manifest["profiles"] = [{
            "id": "other-profile",
            "version": "1.0.0",
            "modules": ["character-state"],
            "initialization": {
                "contractId": "flyleaf.opening-config",
                "contractVersion": 1,
            },
        }]
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertFalse(profile["available"])
        self.assertIn(
            "PROFILE_NOT_SUPPORTED_BY_ADAPTER", profile["reason_codes"]
        )

    def test_extra_adapter_module_is_not_granted_without_catalog_definition(self):
        self.manifest["profiles"][0]["modules"].append("adapter-internal")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertNotIn("adapter-internal", profile["modules"])

    def test_optional_module_missing_from_card_is_not_opened(self):
        self.card["profiles"][0]["modules"].remove("relationship")
        profile = self.resolve()["profiles"]["life-simulation"]
        self.assertTrue(profile["available"])
        self.assertNotIn("relationship", profile["modules"])

    def test_new_game_filter_rejects_cards_with_no_compatible_profile(self):
        self.card["profiles"][0]["modules"].remove("world-state")
        self.card["profiles"][0]["modules"].remove("character-state")
        result = self.resolve()
        self.assertFalse(is_game_mode_available_for_new_game(result))
        self.assertEqual(get_selectable_profiles(result), [])

    def test_new_game_filter_allows_card_when_any_one_profile_is_compatible(self):
        self.card["profiles"].append(
            card_profile("sandbox", "1.0.0", ["character-state"])
        )
        self.catalog["profiles"].append({
            "id": "sandbox", "version": "1.0.0",
            "requiredModules": ["character-state"], "optionalModules": [],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        self.manifest["profiles"].append({
            "id": "sandbox", "version": "2.0.0",
            "modules": ["character-state"],
            "initialization": {
                "contractId": "flyleaf.opening-config", "contractVersion": 1
            },
        })
        result = self.resolve()
        self.assertTrue(is_game_mode_available_for_new_game(result))
        choices = get_selectable_profiles(result)
        self.assertEqual([item["profile_id"] for item in choices], ["life-simulation"])

    def test_new_game_filter_does_not_select_a_profile_automatically(self):
        result = self.resolve()
        choices = get_selectable_profiles(result)
        self.assertEqual(len(choices), 1)
        self.assertEqual(choices[0]["profile_id"], "life-simulation")
        self.assertNotIn("selectedProfile", result)
        self.assertNotIn("selected_profile", result)

    def test_undeclared_profile_selection_returns_profile_not_declared(self):
        result = self.resolve()
        selected = get_selected_profile(result, "sandbox")
        self.assertFalse(selected["available"])
        self.assertEqual(selected["reason_codes"], ["PROFILE_NOT_DECLARED"])

    def test_schema_invalid_card_is_rejected_before_semantic_resolution(self):
        self.card["profiles"][0]["modules"].append("world-state")
        result = self.resolve()
        self.assertIn("CARD_CAPABILITY_INVALID", result["fatal_errors"])

    def test_compatibility_snapshot_records_calculation_time(self):
        result = self.resolve()
        self.assertTrue(result["snapshot"]["computedAt"].endswith("+00:00"))

    def test_card_revision_change_invalidates_compatibility_result(self):
        result = self.resolve()
        current = dict(result["snapshot"])
        self.assertTrue(is_compatibility_result_current(result, current))
        current["cardRevision"] = "rev-8"
        self.assertFalse(is_compatibility_result_current(result, current))
        self.assertEqual(
            compatibility_snapshot_reason(result, current), "CARD_REVISION_CHANGED"
        )

    def test_target_card_identity_change_invalidates_compatibility_result(self):
        result = self.resolve()
        current = dict(result["snapshot"])
        current["cardId"] = "another-card"
        self.assertFalse(is_compatibility_result_current(result, current))
        self.assertEqual(
            compatibility_snapshot_reason(result, current), "CARD_CONTEXT_CHANGED"
        )

    def test_catalog_manifest_and_provider_changes_invalidate_compatibility_result(self):
        result = self.resolve()
        for field, changed_value in (
            ("catalogVersion", "1.0.1"),
            ("manifestVersion", "1.0.1"),
            ("providerKey", "flyleaf-program:other-mode"),
        ):
            current = dict(result["snapshot"])
            current[field] = changed_value
            self.assertFalse(
                is_compatibility_result_current(result, current), field
            )
            self.assertEqual(
                compatibility_snapshot_reason(result, current),
                "COMPATIBILITY_CONTEXT_CHANGED",
                field,
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
