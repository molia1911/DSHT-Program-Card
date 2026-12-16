"""Executable contract tests for the Flyleaf Program Lifecycle v1 schemas."""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from typing import Any, Callable

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIRECTORY = REPO_ROOT / "schemas"

SCHEMA_FILENAMES = {
    "program_model": "flyleaf-program-model-v1.schema.json",
    "program_model_v2": "flyleaf-program-model-v2.schema.json",
    "program_build": "flyleaf-program-build-v1.schema.json",
    "program_release": "flyleaf-program-release-v1.schema.json",
    "program_release_tombstone": "flyleaf-program-release-tombstone-v1.schema.json",
    "program_binding": "flyleaf-program-binding-v1.schema.json",
    "program_session": "flyleaf-program-session-v1.schema.json",
    "release_usage_ref": "flyleaf-release-usage-ref-v1.schema.json",
    "opening_selection": "flyleaf-opening-selection-v1.schema.json",
}


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


VALIDATORS = {
    name: Draft202012Validator(
        load_json(SCHEMA_DIRECTORY / filename)
    )
    for name, filename in SCHEMA_FILENAMES.items()
}


def digest(character: str = "a") -> str:
    return "sha256:" + character * 64


def card_ref() -> dict[str, Any]:
    return {
        "cardId": "cards/fixture",
        "cardRevision": 3,
    }


def release_ref() -> dict[str, Any]:
    return {
        "releaseId": "release:fixture",
        "releaseDigest": digest("b"),
        "releaseVersion": "1.0.0",
    }


def source_set_ref() -> dict[str, Any]:
    return {
        "sourceDigest": digest("c"),
        "sources": [
            {
                "sourceId": "source:fixture",
                "kind": "card",
                "name": "Fixture source",
                "entryCount": 2,
                "digest": digest("d"),
            }
        ],
        "ruleVersion": "fixture-rules-v1",
    }


def author_source() -> dict[str, Any]:
    return {
        "presetId": "opening:fixture",
        "contentDigest": digest("a"),
        "presetDigest": digest("b"),
        "cardRef": card_ref(),
        "sourceRef": {
            "cardId": "cards/fixture",
            "cardRevision": 3,
            "source": "alternate_greetings",
            "sourceIndex": 0,
        },
        "selectedAt": 1700000000,
    }


def session_opening_selection_ref() -> dict[str, Any]:
    return {
        "selectionId": "selection:fixture",
        "selectionRevision": 1,
        "selectionDigest": digest("a"),
    }


def frozen_opening_ref() -> dict[str, Any]:
    return {
        "frozenOpeningId": "frozen-opening:fixture",
        "frozenRevision": 1,
        "snapshotDigest": digest("b"),
    }


def runtime_link() -> dict[str, Any]:
    return {
        "runtimeId": "flyleaf.runtime",
        "contractVersion": 1,
        "linkedAt": 1700000000,
        "readbackDigest": digest("c"),
    }


def valid_program_model() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "modelId": "model:fixture",
        "modelRevision": 1,
        "cardRef": card_ref(),
        "sourceSetRef": source_set_ref(),
        "engineProfileRef": {
            "profileId": "flyleaf.engine",
            "profileVersion": "1.0.0",
            "contractVersion": 1,
        },
        "model": {
            "protagonist": {
                "displayName": "Fixture protagonist",
                "identity": "Fixture identity",
            },
            "scene": {
                "location": "Fixture location",
                "time": "Fixture time",
                "situation": "Fixture situation",
            },
            "cast": ["Fixture cast member"],
            "relationships": [
                {
                    "person": "Fixture cast member",
                    "relation": "Fixture relation",
                }
            ],
            "stateVariables": [
                {
                    "path": "world.rain",
                    "type": "boolean",
                    "required": True,
                }
            ],
            "modules": [
                {
                    "moduleId": "opening",
                    "moduleVersion": "1.0.0",
                    "enabled": True,
                }
            ],
            "allowedActions": ["Fixture action"],
            "minimumRules": ["Fixture rule"],
            "limitations": ["Fixture limitation"],
            "requiredConfirmations": ["Fixture confirmation"],
        },
        "provenance": {
            "modelOrigin": "local",
            "evidenceRefs": [
                {
                    "kind": "card",
                    "refId": "evidence:card",
                    "digest": digest("d"),
                }
            ],
        },
        "modelDigest": digest("a"),
        "createdAt": 1700000000,
        "updatedAt": 1700000001,
    }


def valid_program_model_v2() -> dict[str, Any]:
    return {
        "schemaVersion": 2,
        "modelId": "model:fixture",
        "modelRevision": 1,
        "cardRef": card_ref(),
        "sourceSetRef": source_set_ref(),
        "engineProfileRef": {
            "profileId": "flyleaf.engine",
            "profileVersion": "1.0.0",
            "contractVersion": 1,
        },
        "model": {
            "defaultTemplate": {
                "protagonist": {
                    "displayName": "Fixture protagonist",
                    "identity": "Fixture identity",
                },
                "scene": {
                    "location": "Fixture location",
                    "time": "Fixture time",
                    "situation": "Fixture situation",
                },
                "cast": ["Fixture cast member"],
                "relationships": [
                    {
                        "person": "Fixture cast member",
                        "relation": "Fixture relation",
                    }
                ],
            },
            "stateVariables": [
                {
                    "path": "world.rain",
                    "type": "boolean",
                    "required": True,
                }
            ],
            "modules": [
                {
                    "moduleId": "opening",
                    "moduleVersion": "1.0.0",
                    "enabled": True,
                }
            ],
            "allowedActions": ["Fixture action"],
            "minimumRules": ["Fixture rule"],
            "limitations": ["Fixture limitation"],
            "requiredConfirmations": ["Fixture confirmation"],
        },
        "provenance": {
            "modelOrigin": "local",
            "evidenceRefs": [
                {
                    "kind": "card",
                    "refId": "evidence:card",
                    "digest": digest("d"),
                }
            ],
        },
        "modelDigest": digest("a"),
        "createdAt": 1700000000,
        "updatedAt": 1700000001,
    }


def valid_program_build(status: str = "succeeded") -> dict[str, Any]:
    value = {
        "schemaVersion": 1,
        "buildId": "build:fixture",
        "modelRef": {
            "modelId": "model:fixture",
            "modelRevision": 1,
            "modelDigest": digest("a"),
        },
        "compilerRef": {
            "compilerId": "flyleaf.compiler",
            "compilerVersion": "1.0.0",
        },
        "status": status,
        "inputDigest": digest("b"),
        "diagnostics": [],
        "moduleSummary": [
            {
                "moduleId": "opening",
                "moduleVersion": "1.0.0",
            }
        ],
        "runtimeRequirement": {
            "runtimeId": "flyleaf.runtime",
            "contractVersion": 1,
        },
        "createdAt": 1700000000,
    }
    if status == "succeeded":
        value["buildDigest"] = digest("c")
        value["outputDigest"] = digest("d")
        value["completedAt"] = 1700000001
    return value


def valid_program_release() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "releaseId": "release:fixture",
        "releaseVersion": "1.0.0",
        "releaseDigest": digest("a"),
        "cardRef": card_ref(),
        "modelRef": {
            "modelId": "model:fixture",
            "modelRevision": 1,
            "modelDigest": digest("b"),
        },
        "buildProvenance": {
            "buildId": "build:fixture",
            "buildDigest": digest("c"),
            "buildOutputDigest": digest("d"),
            "compilerId": "flyleaf.compiler",
            "compilerVersion": "1.0.0",
        },
        "sourceSetRef": source_set_ref(),
        "runtimeContractRef": {
            "runtimeId": "flyleaf.runtime",
            "contractId": "flyleaf.lifecycle",
            "contractVersion": 1,
            "capabilityDigest": digest("e"),
        },
        "modules": [
            {
                "moduleId": "opening",
                "moduleVersion": "1.0.0",
                "required": True,
            }
        ],
        "compatibilityRequirements": {
            "minRuntimeContractVersion": 1,
            "requiredModuleIds": ["opening"],
            "sourceRevisionSensitive": True,
        },
        "payload": {
            "payloadVersion": 1,
            "artifactDigest": digest("f"),
            "artifacts": [
                {
                    "kind": "model",
                    "mediaType": "application/schema+json",
                    "digest": digest("a"),
                    "sizeBytes": 256,
                    "storageKey": "releases/fixture/model.json",
                }
            ],
        },
        "publishedAt": 1700000000,
        "lifecycleStatus": "published",
    }


def valid_program_release_tombstone() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "releaseId": "release:fixture",
        "releaseDigest": digest("a"),
        "cardRef": card_ref(),
        "deletedAt": 1700000000,
        "reasonCode": "RELEASE_DELETED",
        "replacedByReleaseId": None,
    }


def valid_program_binding(status: str = "active") -> dict[str, Any]:
    compatibility_status = {
        "unbound": "unknown",
        "active": "ok",
        "needs_review": "needs_review",
        "blocked": "blocked",
    }[status]
    has_source = status != "unbound"
    return {
        "schemaVersion": 1,
        "bindingId": "binding:fixture",
        "cardId": "cards/fixture",
        "bindingRevision": 2,
        "status": status,
        "releaseRef": release_ref() if has_source else None,
        "compatibility": {
            "status": compatibility_status,
            "reasonCodes": [],
            "checkedAt": 1700000000,
            "currentCardRevision": 3 if has_source else None,
            "currentSourceDigest": digest("c") if has_source else None,
        },
        "checkedSource": {
            "cardRevision": 3 if has_source else None,
            "sourceDigest": digest("c") if has_source else None,
        },
        "selectedAt": 1700000000 if has_source else None,
        "updatedAt": 1700000001,
    }


def valid_program_session(
    versioning_mode: str = "release_locked",
    status: str = "runtime_linked",
) -> dict[str, Any]:
    release_locked = versioning_mode == "release_locked"
    value = {
        "schemaVersion": 1,
        "sessionId": "session:fixture",
        "sessionRevision": 1,
        "gameId": "game:fixture",
        "lockedCardRef": {
            "cardId": "cards/fixture",
            "cardRevision": 3 if release_locked else None,
        },
        "status": status,
        "versioningMode": versioning_mode,
        "releaseRef": release_ref() if release_locked else None,
        "openingSelectionRef": None,
        "createdFromBindingRevision": 2 if release_locked else None,
        "compatibility": {
            "status": "ok" if release_locked else "unknown",
            "reasonCodes": [],
        },
        "createdAt": 1700000000,
        "updatedAt": 1700000001,
    }
    if release_locked:
        value["usageRefId"] = "usage:fixture"
    if status in ("frozen", "runtime_linked"):
        value["openingSelectionRef"] = session_opening_selection_ref()
        value["frozenOpeningRef"] = frozen_opening_ref()
    if status == "runtime_linked":
        value["runtimeLink"] = runtime_link()
    return value


def valid_release_usage_ref() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "releaseId": "release:fixture",
        "releaseDigest": digest("a"),
        "usageProtocolVersion": 1,
        "coverage": {
            "state": "complete",
            "trackedFromPublishedAt": 1700000000,
            "coverageStartedAt": 1700000000,
            "legacySessionsMayExist": False,
        },
        "refsRevision": 3,
        "refs": [
            {
                "usageRefId": f"usage:{state}",
                "sessionId": f"session:{state}",
                "gameId": f"game:{state}",
                "state": state,
                "reservedAt": 1700000000,
                "updatedAt": 1700000001,
            }
            for state in ("reserved", "live", "removed")
        ],
        "lastReconciledAt": 1700000002,
    }


def valid_opening_selection(
    final_mode: str = "card",
    include_author: bool = True,
) -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "selectionId": "selection:fixture",
        "selectionRevision": 1,
        "selectionDigest": digest("a"),
        "authorSource": author_source() if include_author else None,
        "finalOpening": {
            "mode": final_mode,
            "draftId": "opening-draft:fixture",
            "draftRevision": 1,
            "contentDigest": digest("b"),
            "updatedAt": 1700000000,
        },
        "selectedAt": 1700000000,
        "updatedAt": 1700000001,
    }


VALID_SAMPLES: dict[str, Callable[[], dict[str, Any]]] = {
    "program_model": valid_program_model,
    "program_model_v2": valid_program_model_v2,
    "program_build": valid_program_build,
    "program_release": valid_program_release,
    "program_release_tombstone": valid_program_release_tombstone,
    "program_binding": valid_program_binding,
    "program_session": valid_program_session,
    "release_usage_ref": valid_release_usage_ref,
    "opening_selection": valid_opening_selection,
}


def errors(name: str, instance: dict[str, Any]) -> list[str]:
    return [
        error.message
        for error in VALIDATORS[name].iter_errors(instance)
    ]


def set_path(instance: dict[str, Any], path: tuple[Any, ...], value: Any) -> None:
    target: Any = instance
    for part in path[:-1]:
        target = target[part]
    target[path[-1]] = value


class ProgramLifecycleContractTests(unittest.TestCase):
    def test_valid_program_model(self) -> None:
        self.assertEqual(errors("program_model", valid_program_model()), [])

    def test_valid_program_model_v2(self) -> None:
        self.assertEqual(errors("program_model_v2", valid_program_model_v2()), [])

    def test_valid_program_build(self) -> None:
        self.assertEqual(errors("program_build", valid_program_build()), [])

    def test_valid_program_release(self) -> None:
        self.assertEqual(errors("program_release", valid_program_release()), [])

    def test_valid_program_release_tombstone(self) -> None:
        self.assertEqual(
            errors("program_release_tombstone", valid_program_release_tombstone()),
            [],
        )

    def test_valid_program_binding(self) -> None:
        for status in ("unbound", "active", "needs_review", "blocked"):
            with self.subTest(status=status):
                self.assertEqual(
                    errors("program_binding", valid_program_binding(status)),
                    [],
                )

    def test_valid_program_session(self) -> None:
        for versioning_mode in ("release_locked", "legacy_unversioned"):
            for status in ("draft", "frozen", "runtime_linked"):
                with self.subTest(
                    versioning_mode=versioning_mode,
                    status=status,
                ):
                    self.assertEqual(
                        errors(
                            "program_session",
                            valid_program_session(versioning_mode, status),
                        ),
                        [],
                    )

    def test_valid_release_usage_ref(self) -> None:
        self.assertEqual(
            errors("release_usage_ref", valid_release_usage_ref()),
            [],
        )

    def test_valid_opening_selection(self) -> None:
        for final_mode, include_author in (
            ("card", True),
            ("rewrite", True),
            ("custom", False),
        ):
            with self.subTest(final_mode=final_mode):
                self.assertEqual(
                    errors(
                        "opening_selection",
                        valid_opening_selection(final_mode, include_author),
                    ),
                    [],
                )

    def test_rejects_unknown_top_level_fields(self) -> None:
        for name, sample_factory in VALID_SAMPLES.items():
            with self.subTest(schema=name):
                value = sample_factory()
                value["unexpectedField"] = "must be rejected"
                self.assertNotEqual(errors(name, value), [])

    def test_rejects_unknown_nested_fields(self) -> None:
        cases = (
            ("program_model", ("provenance",)),
            ("program_model_v2", ("provenance",)),
            ("program_build", ("modelRef",)),
            ("program_release", ("payload", "artifacts", 0)),
            ("program_release_tombstone", ("cardRef",)),
            ("program_binding", ("releaseRef",)),
            ("program_session", ("openingSelectionRef",)),
            ("release_usage_ref", ("coverage",)),
            ("opening_selection", ("authorSource",)),
        )
        for name, path in cases:
            with self.subTest(schema=name):
                value = VALID_SAMPLES[name]()
                target: Any = value
                for part in path:
                    target = target[part]
                target["unexpectedField"] = "must be rejected"
                self.assertNotEqual(errors(name, value), [])

    def test_rejects_invalid_digests(self) -> None:
        cases = {
            "program_model": ("modelDigest",),
            "program_build": ("inputDigest",),
            "program_release": ("releaseDigest",),
            "program_release_tombstone": ("releaseDigest",),
            "program_binding": ("checkedSource", "sourceDigest"),
            "program_session": ("releaseRef", "releaseDigest"),
            "release_usage_ref": ("releaseDigest",),
            "opening_selection": ("selectionDigest",),
        }
        for name, path in cases.items():
            with self.subTest(schema=name):
                value = VALID_SAMPLES[name]()
                set_path(value, path, "sha256:short")
                self.assertNotEqual(errors(name, value), [])

    def test_model_provenance_no_longer_contains_source_scope(self) -> None:
        for field, value in (
            ("sourceDigest", digest("a")),
            ("ruleVersion", "fixture-rules-v1"),
        ):
            with self.subTest(field=field):
                sample = valid_program_model()
                sample["provenance"][field] = value
                self.assertNotEqual(errors("program_model", sample), [])

    def test_succeeded_build_requires_completion_fields(self) -> None:
        required_fields = (
            "buildDigest",
            "outputDigest",
            "moduleSummary",
            "runtimeRequirement",
            "completedAt",
        )
        for field in required_fields:
            with self.subTest(field=field):
                value = valid_program_build()
                del value[field]
                self.assertNotEqual(errors("program_build", value), [])

    def test_succeeded_build_rejects_error_diagnostics(self) -> None:
        value = valid_program_build()
        value["diagnostics"] = [
            {
                "code": "FIXTURE_COMPILE_WARNING",
                "severity": "warning",
                "message": "Fixture warning",
            }
        ]
        self.assertEqual(errors("program_build", value), [])
        value["diagnostics"][0]["severity"] = "error"
        self.assertNotEqual(errors("program_build", value), [])

    def test_failed_build_requires_error_codes_and_completion(self) -> None:
        value = valid_program_build("failed")
        value["completedAt"] = 1700000001
        self.assertNotEqual(errors("program_build", value), [])
        value["errorCodes"] = []
        self.assertNotEqual(errors("program_build", value), [])
        value["errorCodes"] = ["FIXTURE_COMPILE_FAILED"]
        self.assertEqual(errors("program_build", value), [])
        del value["completedAt"]
        self.assertNotEqual(errors("program_build", value), [])

    def test_building_build_forbids_completion_fields(self) -> None:
        value = valid_program_build("building")
        self.assertEqual(errors("program_build", value), [])
        for field, field_value in (
            ("buildDigest", digest("c")),
            ("outputDigest", digest("d")),
            ("completedAt", 1700000001),
        ):
            with self.subTest(field=field):
                invalid_value = valid_program_build("building")
                invalid_value[field] = field_value
                self.assertNotEqual(errors("program_build", invalid_value), [])

    def test_release_requires_new_identity_and_storage_fields(self) -> None:
        cases = (
            ("cardRef", lambda value: value.pop("cardRef")),
            (
                "buildOutputDigest",
                lambda value: value["buildProvenance"].pop("buildOutputDigest"),
            ),
            (
                "storageKey",
                lambda value: value["payload"]["artifacts"][0].pop("storageKey"),
            ),
        )
        for field, mutate in cases:
            with self.subTest(field=field):
                value = valid_program_release()
                mutate(value)
                self.assertNotEqual(errors("program_release", value), [])

    def test_release_lifecycle_status_excludes_deleted(self) -> None:
        for status in ("published", "revoked", "archived"):
            with self.subTest(status=status):
                value = valid_program_release()
                value["lifecycleStatus"] = status
                self.assertEqual(errors("program_release", value), [])
        value = valid_program_release()
        value["lifecycleStatus"] = "deleted"
        self.assertNotEqual(errors("program_release", value), [])

    def test_unbound_binding_requires_unknown_compatibility(self) -> None:
        value = valid_program_binding("unbound")
        value["releaseRef"] = release_ref()
        self.assertNotEqual(errors("program_binding", value), [])
        value = valid_program_binding("unbound")
        value["compatibility"]["status"] = "ok"
        self.assertNotEqual(errors("program_binding", value), [])

    def test_bound_binding_requires_release_ref(self) -> None:
        for status in ("active", "needs_review", "blocked"):
            with self.subTest(status=status):
                value = valid_program_binding(status)
                value["releaseRef"] = None
                self.assertNotEqual(errors("program_binding", value), [])

    def test_active_binding_requires_ok_and_current_source(self) -> None:
        mutations = (
            lambda value: value["compatibility"].__setitem__("status", "needs_review"),
            lambda value: value["compatibility"].__setitem__(
                "currentCardRevision",
                None,
            ),
            lambda value: value["compatibility"].__setitem__(
                "currentSourceDigest",
                None,
            ),
            lambda value: value["checkedSource"].__setitem__("cardRevision", None),
            lambda value: value["checkedSource"].__setitem__("sourceDigest", None),
            lambda value: value.__setitem__("selectedAt", None),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(mutation=index):
                value = valid_program_binding("active")
                mutate(value)
                self.assertNotEqual(errors("program_binding", value), [])

    def test_blocked_binding_requires_blocked_compatibility(self) -> None:
        value = valid_program_binding("blocked")
        value["compatibility"]["status"] = "needs_review"
        self.assertNotEqual(errors("program_binding", value), [])

    def test_release_locked_session_requires_version_binding(self) -> None:
        mutations = (
            lambda value: value.__setitem__("releaseRef", None),
            lambda value: value.__setitem__("createdFromBindingRevision", None),
            lambda value: value.pop("usageRefId"),
            lambda value: value["lockedCardRef"].__setitem__("cardRevision", None),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(mutation=index):
                value = valid_program_session()
                mutate(value)
                self.assertNotEqual(errors("program_session", value), [])

    def test_legacy_session_forbids_release_usage_and_binding_revision(self) -> None:
        mutations = (
            lambda value: value.__setitem__("releaseRef", release_ref()),
            lambda value: value.__setitem__("createdFromBindingRevision", 2),
            lambda value: value.__setitem__("usageRefId", "usage:fixture"),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(mutation=index):
                value = valid_program_session(
                    "legacy_unversioned",
                    "runtime_linked",
                )
                mutate(value)
                self.assertNotEqual(errors("program_session", value), [])

    def test_draft_session_forbids_frozen_and_runtime_fields(self) -> None:
        mutations = (
            lambda value: value.__setitem__("frozenOpeningRef", frozen_opening_ref()),
            lambda value: value.__setitem__("runtimeLink", runtime_link()),
            lambda value: value.__setitem__(
                "receiptRef",
                {
                    "refId": "receipt:fixture",
                    "revision": 1,
                    "digest": digest("d"),
                },
            ),
        )
        for index, mutate in enumerate(mutations):
            with self.subTest(mutation=index):
                value = valid_program_session("release_locked", "draft")
                mutate(value)
                self.assertNotEqual(errors("program_session", value), [])

    def test_frozen_session_requires_and_excludes_status_specific_fields(self) -> None:
        missing_opening = valid_program_session("release_locked", "frozen")
        missing_opening["openingSelectionRef"] = None
        self.assertNotEqual(errors("program_session", missing_opening), [])

        missing_frozen = valid_program_session("release_locked", "frozen")
        del missing_frozen["frozenOpeningRef"]
        self.assertNotEqual(errors("program_session", missing_frozen), [])

        with_runtime = valid_program_session("release_locked", "frozen")
        with_runtime["runtimeLink"] = runtime_link()
        self.assertNotEqual(errors("program_session", with_runtime), [])

        with_receipt = valid_program_session("release_locked", "frozen")
        with_receipt["receiptRef"] = {
            "refId": "receipt:fixture",
            "revision": 1,
            "digest": digest("d"),
        }
        self.assertNotEqual(errors("program_session", with_receipt), [])

    def test_runtime_linked_session_requires_linkage_chain(self) -> None:
        for field in (
            "openingSelectionRef",
            "frozenOpeningRef",
            "runtimeLink",
        ):
            with self.subTest(field=field):
                value = valid_program_session("release_locked", "runtime_linked")
                del value[field]
                self.assertNotEqual(errors("program_session", value), [])

        null_opening = valid_program_session("release_locked", "runtime_linked")
        null_opening["openingSelectionRef"] = None
        self.assertNotEqual(errors("program_session", null_opening), [])

    def test_card_and_rewrite_openings_require_author_source(self) -> None:
        for final_mode in ("card", "rewrite"):
            with self.subTest(final_mode=final_mode):
                value = valid_opening_selection(final_mode, include_author=False)
                self.assertNotEqual(errors("opening_selection", value), [])

    def test_final_opening_requires_all_projection_fields(self) -> None:
        for field in (
            "mode",
            "draftId",
            "draftRevision",
            "contentDigest",
            "updatedAt",
        ):
            with self.subTest(field=field):
                value = valid_opening_selection()
                del value["finalOpening"][field]
                self.assertNotEqual(errors("opening_selection", value), [])

    def test_ledger_requires_protocol_and_coverage_shape(self) -> None:
        for field in (
            "state",
            "trackedFromPublishedAt",
            "coverageStartedAt",
            "legacySessionsMayExist",
        ):
            with self.subTest(field=field):
                value = valid_release_usage_ref()
                del value["coverage"][field]
                self.assertNotEqual(errors("release_usage_ref", value), [])

        invalid_protocol = valid_release_usage_ref()
        invalid_protocol["usageProtocolVersion"] = 2
        self.assertNotEqual(errors("release_usage_ref", invalid_protocol), [])

    def test_complete_ledger_coverage_excludes_legacy_sessions(self) -> None:
        value = valid_release_usage_ref()
        value["coverage"]["legacySessionsMayExist"] = True
        self.assertNotEqual(errors("release_usage_ref", value), [])
        value["coverage"]["state"] = "partial"
        self.assertEqual(errors("release_usage_ref", value), [])

    def test_ledger_rejects_removed_count_fields(self) -> None:
        for field in ("reservedCount", "liveCount", "removedCount"):
            with self.subTest(field=field):
                value = valid_release_usage_ref()
                value[field] = 1
                self.assertNotEqual(errors("release_usage_ref", value), [])

    def test_usage_ledger_refs_require_complete_reference_structure(self) -> None:
        for field in (
            "usageRefId",
            "sessionId",
            "gameId",
            "state",
            "reservedAt",
            "updatedAt",
        ):
            with self.subTest(missing_field=field):
                value = valid_release_usage_ref()
                del value["refs"][0][field]
                self.assertNotEqual(errors("release_usage_ref", value), [])

        invalid_state = valid_release_usage_ref()
        invalid_state["refs"][0]["state"] = "active"
        self.assertNotEqual(errors("release_usage_ref", invalid_state), [])


if __name__ == "__main__":
    unittest.main()
