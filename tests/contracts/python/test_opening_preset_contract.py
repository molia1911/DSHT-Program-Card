"""Executable contract tests for Flyleaf Opening Preset v1."""
from __future__ import annotations

import json
import unittest
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

REPO_ROOT = Path(__file__).resolve().parents[3]
SCHEMA_PATH = REPO_ROOT / "schemas" / "flyleaf-opening-preset-v1.schema.json"


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


SCHEMA = load_json(SCHEMA_PATH)
VALIDATOR = Draft202012Validator(SCHEMA)


def digest(character: str = "a") -> str:
    return "sha256:" + character * 64


def valid_preset() -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "presetId": "opening:fixture",
        "revision": 1,
        "sourceRef": {
            "cardId": "cards/fixture",
            "cardRevision": 7,
            "source": "alternate_greetings",
            "sourceIndex": 0,
        },
        "label": "雨夜开场",
        "preview": "雨夜，你走进旧巷尽头的旅店。",
        "contentLength": 18,
        "contentDigest": digest("a"),
        "kind": "narrative",
        "impactLevel": "B",
        "newGameEligibility": "eligible",
        "requiresUserReview": True,
        "reasonCodes": [
            "OPENING_KIND_NARRATIVE",
            "OPENING_IMPACT_B_BINDING_OR_STATE_CHANGE",
        ],
        "confidence": 0.82,
        "initialBindings": {
            "protagonist": {
                "identity": "学生",
                "age": 19,
            },
            "scene": {
                "location": "旧巷旅店",
                "time": "雨夜",
            },
            "cast": ["祝南枝"],
            "relationships": [
                {
                    "person": "祝南枝",
                    "relation": "旧友",
                }
            ],
            "confidence": 0.68,
        },
        "stateSeed": {
            "kind": "initvar",
            "status": "explicit",
            "confidence": 0.9,
            "values": {
                "世界.时间": "2027-09-01",
                "主角.年龄": 19,
                "主角.标签": ["学生", "独立"],
            },
            "valueCount": 3,
            "rawDigest": digest("b"),
            "diagnostics": [],
        },
        "worldbookRefs": [
            {
                "sourceId": "source:card-book",
                "entryId": "entry:zhunanzhi",
                "title": "人物·祝南枝",
                "enabled": False,
                "matchedKeys": ["祝南枝", "旧巷"],
                "constant": False,
            }
        ],
        "dependencyChecks": [
            {
                "code": "OPENING_WORLDBOOK_ENTRY_DISABLED",
                "severity": "warning",
                "messageCode": "ENABLE_OR_REMOVE_DISABLED_WORLDBOOK_ENTRY",
                "sourceId": "source:card-book",
                "entryId": "entry:zhunanzhi",
            }
        ],
        "implicitRequirements": {
            "priorStoryRisk": "possible",
            "protagonistAgeHints": [19],
            "relationshipStageHints": ["重逢"],
            "worldbookSwitchRisk": "strong",
            "explicitConsentRisk": "unknown",
        },
        "ruleVersion": "opening-preset-rules-v1",
        "digest": digest("c"),
    }


def errors(instance: dict[str, Any]) -> list[str]:
    return [error.message for error in VALIDATOR.iter_errors(instance)]


class OpeningPresetContractTests(unittest.TestCase):
    def test_valid_opening_preset(self) -> None:
        self.assertEqual(errors(valid_preset()), [])

    def test_rejects_unknown_fields(self) -> None:
        value = valid_preset()
        value["rawOpeningText"] = "must not be copied into the contract"
        self.assertNotEqual(errors(value), [])

    def test_rejects_invalid_digests_and_impact_levels(self) -> None:
        for mutate in (
            lambda value: value.__setitem__("contentDigest", "sha256:short"),
            lambda value: value.__setitem__("impactLevel", "E"),
            lambda value: value.__setitem__("newGameEligibility", "yes"),
        ):
            value = valid_preset()
            mutate(value)
            self.assertNotEqual(errors(value), [])

    def test_state_seed_values_must_be_flat_scalars_or_scalar_arrays(self) -> None:
        value = valid_preset()
        value["stateSeed"]["values"]["世界"] = {
            "时间": "2027-09-01"
        }
        self.assertNotEqual(errors(value), [])

    def test_state_seed_is_bounded_to_128_paths(self) -> None:
        value = valid_preset()
        value["stateSeed"]["values"] = {
            f"路径.{index}": index for index in range(129)
        }
        value["stateSeed"]["valueCount"] = 129
        self.assertNotEqual(errors(value), [])

    def test_state_seed_can_explicitly_represent_absence(self) -> None:
        value = valid_preset()
        value["stateSeed"] = {
            "kind": "none",
            "status": "absent",
            "confidence": 0,
            "values": {},
            "valueCount": 0,
            "rawDigest": None,
            "diagnostics": [],
        }
        self.assertEqual(errors(value), [])

    def test_empty_opening_is_representable_but_not_eligible(self) -> None:
        value = valid_preset()
        value.update({
            "label": "空开场",
            "preview": "",
            "contentLength": 0,
            "kind": "empty",
            "newGameEligibility": "ineligible",
            "requiresUserReview": True,
        })
        self.assertEqual(errors(value), [])


if __name__ == "__main__":
    unittest.main()
