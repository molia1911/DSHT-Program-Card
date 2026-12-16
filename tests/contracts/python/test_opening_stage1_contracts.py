"""Reference tests for the Phase 1 opening declaration and delivery contracts.

These tests validate the public JSON Schemas plus the documented semantic
rules that JSON Schema cannot express by itself. They do not implement the
production opening engine or the minimum consumer.
"""
from __future__ import annotations

import copy
import json
import unittest
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIR = REPO_ROOT / "schemas"
SCHEMA_FILES = {
    "declaration": SCHEMA_DIR / "flyleaf-opening-card-declaration-v2.schema.json",
    "configuration": SCHEMA_DIR / "flyleaf-opening-configuration-v2.schema.json",
    "request": SCHEMA_DIR / "flyleaf-opening-request-v1.schema.json",
    "receipt": SCHEMA_DIR / "flyleaf-opening-receipt-v1.schema.json",
}


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


SCHEMAS = {name: load_json(path) for name, path in SCHEMA_FILES.items()}


def schema_errors(instance: dict[str, Any], schema_name: str) -> list[str]:
    validator = Draft202012Validator(SCHEMAS[schema_name])
    return [error.message for error in validator.iter_errors(instance)]


def json_scalar_key(value: Any) -> tuple[str, Any] | None:
    if isinstance(value, bool):
        return ("boolean", value)
    if isinstance(value, (int, float)):
        return ("number", value)
    if isinstance(value, str):
        return ("string", value)
    return None


def option_value(option: Any) -> Any:
    return option if isinstance(option, str) else option["value"]


def declaration_semantic_errors(
    declaration: dict[str, Any],
    supported_modules: set[str] | None = None,
) -> list[str]:
    """Evaluate documented declaration rules that span multiple fields."""
    if schema_errors(declaration, "declaration"):
        return ["DECLARATION_SCHEMA_INVALID"]

    supported = supported_modules or {"world-state", "relationship"}
    errors: list[str] = []
    profiles = declaration["opening"]["profiles"]
    profile_ids = [profile["id"] for profile in profiles]
    if len(profile_ids) != len(set(profile_ids)):
        errors.append("PROFILE_ID_NOT_UNIQUE")

    for profile in profiles:
        field_keys = [field["key"] for field in profile["fields"]]
        if len(field_keys) != len(set(field_keys)):
            errors.append("FIELD_KEY_NOT_UNIQUE")
        if sum(field["type"] == "name" for field in profile["fields"]) > 1:
            errors.append("MULTIPLE_NAME_FIELDS")

        declared_modules = profile.get("modules", {})
        required = set(declared_modules.get("required", []))
        optional = set(declared_modules.get("optional", []))
        declared_module_ids = required | optional
        if required & optional:
            errors.append("MODULE_REQUIRED_OPTIONAL_OVERLAP")
        if not declared_module_ids.issubset(supported):
            errors.append("MODULE_NOT_SUPPORTED")

        previous: set[str] = set()
        for field in profile["fields"]:
            field_type = field["type"]
            option_values: list[Any] = []
            if field_type in {"choice", "multi"} and not field.get("options"):
                errors.append("OPTIONS_REQUIRED")
            elif field_type in {"choice", "multi"}:
                option_values = [
                    option_value(option) for option in field["options"]
                ]
                option_keys = [
                    json_scalar_key(value) for value in option_values
                ]
                if any(key is None for key in option_keys):
                    errors.append("OPTION_VALUE_TYPE_INVALID")
                elif len(option_keys) != len(set(option_keys)):
                    errors.append("OPTION_VALUE_NOT_UNIQUE")
            if field_type == "slider":
                if "min" not in field or "max" not in field:
                    errors.append("SLIDER_RANGE_REQUIRED")
                elif field["min"] >= field["max"]:
                    errors.append("SLIDER_RANGE_INVALID")
            if field_type == "note" and "text" not in field:
                errors.append("NOTE_TEXT_REQUIRED")

            if "default" in field:
                default = field["default"]
                if field_type in {"note", "group"}:
                    errors.append("DEFAULT_FOR_VALUE_LESS_FIELD")
                elif field_type in {"name", "text"}:
                    if not isinstance(default, str):
                        errors.append("DEFAULT_TYPE_MISMATCH")
                elif field_type == "toggle":
                    if not isinstance(default, bool):
                        errors.append("DEFAULT_TYPE_MISMATCH")
                elif field_type == "slider":
                    if (
                        isinstance(default, bool)
                        or not isinstance(default, (int, float))
                    ):
                        errors.append("DEFAULT_TYPE_MISMATCH")
                    elif (
                        ("min" in field and default < field["min"])
                        or ("max" in field and default > field["max"])
                    ):
                        errors.append("DEFAULT_OUT_OF_RANGE")
                elif field_type == "choice":
                    if json_scalar_key(default) not in {
                        json_scalar_key(value) for value in option_values
                    }:
                        errors.append("CHOICE_DEFAULT_NOT_IN_OPTIONS")
                elif field_type == "multi":
                    if not isinstance(default, list):
                        errors.append("DEFAULT_TYPE_MISMATCH")
                    else:
                        default_keys = [
                            json_scalar_key(value) for value in default
                        ]
                        if any(key is None for key in default_keys):
                            errors.append("DEFAULT_TYPE_MISMATCH")
                        elif len(default_keys) != len(set(default_keys)):
                            errors.append("MULTI_DEFAULT_NOT_UNIQUE")
                        elif not set(default_keys).issubset(
                            {
                                json_scalar_key(value)
                                for value in option_values
                            }
                        ):
                            errors.append("MULTI_DEFAULT_NOT_IN_OPTIONS")

            for referenced in field.get("when", {}):
                if referenced not in previous:
                    errors.append("WHEN_REFERENCE_NOT_PREVIOUS")
            binding = field.get("binding")
            if binding and binding["target"] == "module" and not binding.get("module"):
                errors.append("MODULE_BINDING_REQUIRES_MODULE")
            if binding and binding["target"] != "module" and binding.get("module"):
                errors.append("NON_MODULE_BINDING_HAS_MODULE")
            if (
                binding
                and binding.get("module")
                and binding["module"] not in declared_module_ids
            ):
                errors.append("MODULE_BINDING_NOT_DECLARED")
            if binding and any(
                segment in {"__proto__", "prototype", "constructor"}
                for segment in binding["path"].split(".")
            ):
                errors.append("BINDING_PATH_FORBIDDEN")
            previous.add(field["key"])

    return sorted(set(errors))


def configuration_semantic_errors(configuration: dict[str, Any]) -> list[str]:
    """Evaluate documented cross-field configuration rules."""
    if schema_errors(configuration, "configuration"):
        return ["CONFIGURATION_SCHEMA_INVALID"]
    enabled = set(configuration["modules"]["enabled"])
    data_keys = set(configuration["modules"]["data"])
    return [] if enabled == data_keys else ["MODULE_DATA_KEYS_MISMATCH"]


def receipt_semantic_errors(
    receipt: dict[str, Any],
    configuration: dict[str, Any],
) -> list[str]:
    """Compare a receipt with the frozen configuration it claims to consume."""
    if schema_errors(receipt, "receipt"):
        return ["RECEIPT_SCHEMA_INVALID"]
    errors: list[str] = []
    if receipt["target"] != {
        "cardId": configuration["target"]["cardId"],
        "cardRevision": configuration["target"]["cardRevision"],
    }:
        errors.append("RECEIPT_TARGET_MISMATCH")
    if receipt["profile"] != configuration["profile"]:
        errors.append("RECEIPT_PROFILE_MISMATCH")
    if receipt["consumer"] != configuration["consumer"]:
        errors.append("RECEIPT_CONSUMER_MISMATCH")
    if set(receipt["enabledModules"]) != set(configuration["modules"]["enabled"]):
        errors.append("RECEIPT_MODULES_MISMATCH")
    if receipt["openingSessionId"] != configuration["openingSession"]["openingSessionId"]:
        errors.append("RECEIPT_SESSION_MISMATCH")
    return sorted(set(errors))


def sample_profile() -> dict[str, Any]:
    return {
        "id": "arrival",
        "version": "1.0.0",
        "title": "抵达方式",
        "intro": "决定这一局从什么身份和关系开始。",
        "sourceSelection": "optional",
        "modules": {
            "required": ["world-state"],
            "optional": ["relationship"],
        },
        "fields": [
            {
                "key": "player_name",
                "type": "name",
                "label": "你的称呼",
                "maxLength": 40,
            },
            {
                "key": "relationship",
                "type": "choice",
                "label": "初始关系",
                "default": "new",
                "options": [
                    {"value": "new", "label": "初次见面"},
                    {"value": "known", "label": "旧识"},
                ],
                "binding": {
                    "target": "module",
                    "module": "relationship",
                    "path": "start",
                },
            },
            {
                "key": "arrival_note",
                "type": "note",
                "label": "提示",
                "text": "这些选择只决定开局，不决定后续剧情。",
            },
        ],
        "initialConditions": {
            "location": "station",
        },
    }


def sample_declaration() -> dict[str, Any]:
    return {
        "schemaVersion": 2,
        "kind": "program-driven-card",
        "opening": {
            "consumer": {
                "id": "flyleaf.opening-consumer",
                "version": 1,
            },
            "profiles": [sample_profile()],
        },
    }


def sample_configuration() -> dict[str, Any]:
    return {
        "contract": {
            "id": "flyleaf.opening-configuration",
            "version": 2,
        },
        "openingSession": {
            "openingSessionId": "session-1",
            "draftId": "draft-1",
            "draftRevision": 3,
        },
        "target": {
            "cardId": "card-a",
            "cardRevision": 7,
            "cardFingerprint": "sha256:" + ("a" * 64),
        },
        "profile": {
            "id": "arrival",
            "version": "1.0.0",
        },
        "consumer": {
            "id": "flyleaf.opening-consumer",
            "version": 1,
        },
        "values": {
            "player_name": "林",
            "relationship": "known",
        },
        "modules": {
            "enabled": ["relationship", "world-state"],
            "data": {
                "relationship": {"start": "known"},
                "world-state": {"location": "station"},
            },
        },
        "sources": [
            {
                "sourceId": "worldbook-main",
                "kind": "standalone-worldbook",
                "revision": "revision-2",
                "entryRefs": [
                    {
                        "id": "entry-1",
                        "title": "车站",
                        "digest": "sha256:" + ("b" * 64),
                    }
                ],
            }
        ],
        "initialConditions": {
            "location": "station",
        },
    }


def sample_request(configuration: dict[str, Any]) -> dict[str, Any]:
    return {
        "kind": "consume-opening-configuration",
        "schemaVersion": 1,
        "openingSessionId": configuration["openingSession"]["openingSessionId"],
        "consumerRequestId": "consumer-request-1",
        "snapshotId": "snapshot-1",
        "resolvedRevision": 2,
        "draftId": configuration["openingSession"]["draftId"],
        "draftRevision": configuration["openingSession"]["draftRevision"],
        "resolverVersion": 1,
        "resolvedDigest": "sha256:" + ("c" * 64),
    }


def sample_receipt(
    configuration: dict[str, Any],
    request: dict[str, Any],
) -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "phase": "opening_ready",
        "openingSessionId": request["openingSessionId"],
        "consumerRequestId": request["consumerRequestId"],
        "snapshotId": request["snapshotId"],
        "resolvedRevision": request["resolvedRevision"],
        "resolvedDigest": request["resolvedDigest"],
        "target": {
            "cardId": configuration["target"]["cardId"],
            "cardRevision": configuration["target"]["cardRevision"],
        },
        "profile": copy.deepcopy(configuration["profile"]),
        "consumer": copy.deepcopy(configuration["consumer"]),
        "enabledModules": list(configuration["modules"]["enabled"]),
        "readyStateDigest": "sha256:" + ("d" * 64),
        "consumedAt": 1_797_000_000_000,
    }


class DeclarationTests(unittest.TestCase):
    def test_minimal_declarative_profile_is_valid(self) -> None:
        self.assertEqual(declaration_semantic_errors(sample_declaration()), [])

    def test_declaration_does_not_allow_code_or_custom_renderer(self) -> None:
        for forbidden in ("script", "renderer", "template", "html", "css"):
            declaration = sample_declaration()
            declaration[forbidden] = "forbidden"
            self.assertTrue(schema_errors(declaration, "declaration"), forbidden)

    def test_profile_rejects_unknown_executable_surface(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["renderer"] = "custom"
        self.assertTrue(schema_errors(declaration, "declaration"))

    def test_declaration_schema_version_is_strict(self) -> None:
        declaration = sample_declaration()
        declaration["schemaVersion"] = 1
        self.assertTrue(schema_errors(declaration, "declaration"))

    def test_profile_ids_must_be_unique(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"].append(copy.deepcopy(sample_profile()))
        self.assertIn(
            "PROFILE_ID_NOT_UNIQUE",
            declaration_semantic_errors(declaration),
        )

    def test_field_keys_must_be_unique(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"].append({
            "key": "relationship",
            "type": "text",
            "label": "重复",
        })
        self.assertIn(
            "FIELD_KEY_NOT_UNIQUE",
            declaration_semantic_errors(declaration),
        )

    def test_only_one_name_field_is_allowed(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"].append({
            "key": "alias",
            "type": "name",
            "label": "另一个名字",
        })
        self.assertIn(
            "MULTIPLE_NAME_FIELDS",
            declaration_semantic_errors(declaration),
        )

    def test_unknown_field_type_is_rejected_by_schema(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][0]["type"] = "html"
        self.assertTrue(schema_errors(declaration, "declaration"))

    def test_choice_requires_options(self) -> None:
        declaration = sample_declaration()
        del declaration["opening"]["profiles"][0]["fields"][1]["options"]
        self.assertIn(
            "OPTIONS_REQUIRED",
            declaration_semantic_errors(declaration),
        )

    def test_slider_requires_a_valid_range(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"].append({
            "key": "affection",
            "type": "slider",
            "label": "好感",
            "min": 10,
            "max": 10,
        })
        self.assertIn(
            "SLIDER_RANGE_INVALID",
            declaration_semantic_errors(declaration),
        )

    def test_when_must_only_reference_previous_fields(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][0]["when"] = {
            "relationship": "known"
        }
        self.assertIn(
            "WHEN_REFERENCE_NOT_PREVIOUS",
            declaration_semantic_errors(declaration),
        )

    def test_required_and_optional_modules_do_not_overlap(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["modules"]["optional"].append(
            "world-state"
        )
        self.assertIn(
            "MODULE_REQUIRED_OPTIONAL_OVERLAP",
            declaration_semantic_errors(declaration),
        )

    def test_unknown_module_is_rejected(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["modules"]["optional"].append(
            "unknown-module"
        )
        self.assertIn(
            "MODULE_NOT_SUPPORTED",
            declaration_semantic_errors(
                declaration,
                supported_modules={"world-state", "relationship"},
            ),
        )

    def test_module_binding_requires_a_module_id(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["binding"] = {
            "target": "module",
            "path": "start",
        }
        self.assertIn(
            "MODULE_BINDING_REQUIRES_MODULE",
            declaration_semantic_errors(declaration),
        )

    def test_duplicate_option_values_are_rejected(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["options"].append(
            {"value": "known", "label": "重复旧识"}
        )
        self.assertIn(
            "OPTION_VALUE_NOT_UNIQUE",
            declaration_semantic_errors(declaration),
        )

    def test_option_object_requires_an_explicit_value(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["options"][0] = {
            "label": "缺少值"
        }
        self.assertTrue(schema_errors(declaration, "declaration"))

    def test_text_default_must_be_a_string(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][0]["default"] = 1
        self.assertIn(
            "DEFAULT_TYPE_MISMATCH",
            declaration_semantic_errors(declaration),
        )

    def test_choice_default_must_exist_in_options(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["default"] = 1
        self.assertIn(
            "CHOICE_DEFAULT_NOT_IN_OPTIONS",
            declaration_semantic_errors(declaration),
        )

    def test_module_binding_must_reference_a_declared_module(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["binding"][
            "module"
        ] = "undeclared-module"
        self.assertIn(
            "MODULE_BINDING_NOT_DECLARED",
            declaration_semantic_errors(
                declaration,
                supported_modules={
                    "world-state",
                    "relationship",
                    "undeclared-module",
                },
            ),
        )

    def test_binding_path_rejects_prototype_segments(self) -> None:
        declaration = sample_declaration()
        declaration["opening"]["profiles"][0]["fields"][1]["binding"][
            "path"
        ] = "start.__proto__"
        self.assertIn(
            "BINDING_PATH_FORBIDDEN",
            declaration_semantic_errors(declaration),
        )


class ConfigurationTests(unittest.TestCase):
    def test_minimal_configuration_is_valid(self) -> None:
        self.assertEqual(
            configuration_semantic_errors(sample_configuration()),
            [],
        )

    def test_configuration_contract_version_is_strict(self) -> None:
        configuration = sample_configuration()
        configuration["contract"]["version"] = 1
        self.assertTrue(schema_errors(configuration, "configuration"))

    def test_configuration_rejects_runtime_and_playable_fields(self) -> None:
        for forbidden in ("runtime", "receipt", "playable", "provider"):
            configuration = sample_configuration()
            configuration[forbidden] = {}
            self.assertTrue(
                schema_errors(configuration, "configuration"),
                forbidden,
            )

    def test_module_data_keys_must_match_enabled_modules(self) -> None:
        configuration = sample_configuration()
        configuration["modules"]["data"].pop("relationship")
        self.assertEqual(
            configuration_semantic_errors(configuration),
            ["MODULE_DATA_KEYS_MISMATCH"],
        )

    def test_string_and_integer_card_revisions_are_both_opaque(self) -> None:
        configuration = sample_configuration()
        self.assertEqual(
            configuration_semantic_errors(configuration),
            [],
        )
        configuration["target"]["cardRevision"] = "opaque-revision"
        self.assertEqual(
            configuration_semantic_errors(configuration),
            [],
        )

    def test_source_entry_refs_cannot_be_empty(self) -> None:
        configuration = sample_configuration()
        configuration["sources"][0]["entryRefs"] = []
        self.assertTrue(schema_errors(configuration, "configuration"))


class RequestTests(unittest.TestCase):
    def test_minimal_request_is_valid(self) -> None:
        configuration = sample_configuration()
        self.assertEqual(
            schema_errors(sample_request(configuration), "request"),
            [],
        )

    def test_request_rejects_embedded_configuration_payload(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        request["configuration"] = configuration
        self.assertTrue(schema_errors(request, "request"))

    def test_request_requires_a_digest(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        del request["resolvedDigest"]
        self.assertTrue(schema_errors(request, "request"))


class ReceiptTests(unittest.TestCase):
    def test_opening_ready_receipt_is_valid(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        self.assertEqual(
            receipt_semantic_errors(
                sample_receipt(configuration, request),
                configuration,
            ),
            [],
        )

    def test_playable_phase_is_not_part_of_the_phase1_receipt(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        receipt = sample_receipt(configuration, request)
        receipt["phase"] = "playable"
        self.assertTrue(schema_errors(receipt, "receipt"))

    def test_receipt_rejects_adapter_or_entity_evidence(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        for forbidden in ("adapterManifest", "entityBindings", "runtimeEntityId"):
            receipt = sample_receipt(configuration, request)
            receipt[forbidden] = {}
            self.assertTrue(schema_errors(receipt, "receipt"), forbidden)

    def test_receipt_modules_must_match_configuration(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        receipt = sample_receipt(configuration, request)
        receipt["enabledModules"] = ["world-state"]
        self.assertIn(
            "RECEIPT_MODULES_MISMATCH",
            receipt_semantic_errors(receipt, configuration),
        )

    def test_receipt_target_and_profile_must_match(self) -> None:
        configuration = sample_configuration()
        request = sample_request(configuration)
        receipt = sample_receipt(configuration, request)
        receipt["target"]["cardId"] = "other-card"
        receipt["profile"]["version"] = "2.0.0"
        self.assertEqual(
            receipt_semantic_errors(receipt, configuration),
            [
                "RECEIPT_PROFILE_MISMATCH",
                "RECEIPT_TARGET_MISMATCH",
            ],
        )


if __name__ == "__main__":
    unittest.main()
