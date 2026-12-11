"""Test-only reference checks for the V3 per-game Opening Session Repository.

This is an executable specification, not production persistence code. It
models one product-owned saveGameData value inside DSH's shared per-game file
and verifies the Repository rules described in Phase 5 §18.2–§18.3.
"""
from __future__ import annotations

from copy import deepcopy
from math import isfinite
import json
from threading import Barrier, Lock, Thread
import unittest
from typing import Any, Callable


PRODUCT_OWNER = "test-product-two"
GAME_MODE_OWNER = "@tavern/game-mode"
STORAGE_SCHEMA_VERSION = 1
DEFAULT_MAX_BYTES = 224 * 1024


class RepositoryError(RuntimeError):
    pass


class RepositoryRevisionConflict(RepositoryError):
    pass


class OpeningSessionConflict(RepositoryError):
    pass


class DraftRevisionConflict(RepositoryError):
    pass


class RepositoryInvariantError(RepositoryError):
    pass


class InvalidJsonData(RepositoryError):
    pass


class GameDataTooLarge(RepositoryError):
    def __init__(self, measured_bytes: int, max_bytes: int) -> None:
        self.measured_bytes = measured_bytes
        self.max_bytes = max_bytes
        super().__init__(f"GAME_DATA_TOO_LARGE: {measured_bytes} > {max_bytes}")


class GameDataWriteFailure(RepositoryError):
    pass


def _validate_plain_json(value: Any, active: set[int] | None = None) -> None:
    """Accept explicit JSON values; reject silent omission or coercion cases."""
    if value is None or isinstance(value, (str, bool)):
        return
    if type(value) is int:
        return
    if type(value) is float:
        if not isfinite(value):
            raise InvalidJsonData("NON_FINITE_NUMBER")
        return
    if active is None:
        active = set()
    if isinstance(value, list):
        identity = id(value)
        if identity in active:
            raise InvalidJsonData("CIRCULAR_REFERENCE")
        active.add(identity)
        try:
            for item in value:
                _validate_plain_json(item, active)
        finally:
            active.remove(identity)
        return
    if isinstance(value, dict):
        identity = id(value)
        if identity in active:
            raise InvalidJsonData("CIRCULAR_REFERENCE")
        active.add(identity)
        try:
            for key, item in value.items():
                if not isinstance(key, str):
                    raise InvalidJsonData("NON_STRING_OBJECT_KEY")
                _validate_plain_json(item, active)
        finally:
            active.remove(identity)
        return
    raise InvalidJsonData(f"UNSUPPORTED_JSON_VALUE:{type(value).__name__}")


def serialized_json_bytes(value: Any) -> int:
    """Measure compact UTF-8 JSON bytes for the JSON-safe test fixture domain.

    Production must use Buffer.byteLength(JSON.stringify(data), 'utf8') in
    Node. These fixtures use ordinary JSON values and integer-valued numbers,
    avoiding Python/JavaScript floating-point rendering differences.
    """
    _validate_plain_json(value)
    try:
        encoded = json.dumps(
            value,
            ensure_ascii=False,
            separators=(",", ":"),
            allow_nan=False,
        ).encode("utf-8")
    except (TypeError, ValueError, UnicodeError) as error:
        raise InvalidJsonData("JSON_SERIALIZATION_FAILED") from error
    return len(encoded)


def empty_envelope() -> dict[str, Any]:
    return {
        "storageSchemaVersion": STORAGE_SCHEMA_VERSION,
        "repositoryRevision": 0,
        "resolvedRevisionCounter": 0,
        "openingSession": None,
        "draft": None,
        "resolvedSnapshot": None,
    }


def sample_session(session_id: str = "os_001") -> dict[str, Any]:
    return {
        "schemaVersion": 2,
        "openingSessionId": session_id,
        "status": "editing",
        "profileRef": None,
        "draftRef": None,
        "resolvedRef": None,
        "initializationAttempt": None,
        "runtimeLink": {"gameId": "game_001"},
        "createdAt": 1,
        "updatedAt": 1,
    }


def sample_draft(
    session_id: str = "os_001", draft_id: str = "draft_001", revision: int = 1
) -> dict[str, Any]:
    return {
        "draftId": draft_id,
        "openingSessionId": session_id,
        "revision": revision,
        "profileRef": {"id": "life-simulation", "version": "1.0.0"},
        "enabledModules": [],
        "modules": {},
        "entities": {},
        "sources": [],
        "customData": {"note": "initial"},
        "uiState": {},
        "updatedAt": 1,
    }


def sample_snapshot(draft_id: str = "draft_001", draft_revision: int = 1) -> dict[str, Any]:
    return {
        "resolvedSnapshotId": "roc_001",
        "resolvedRevision": 0,
        "sourceDraft": {"draftId": draft_id, "draftRevision": draft_revision},
        "resolverVersion": 1,
        "resolvedDigest": "sha256:" + "a" * 64,
        "status": "frozen",
        "confirmedAt": 200,
    }


class FakeDshGameDataStore:
    """Shared per-game file with isolated product and GameMode owner values."""

    def __init__(self) -> None:
        self.files: dict[str, dict[str, Any]] = {}
        self._locks: dict[str, Lock] = {}
        self._guard = Lock()
        self.save_calls: dict[str, int] = {}
        self.fail_before_write_once: set[str] = set()
        self.fail_after_write_once: set[str] = set()

    def _lock_for(self, game_id: str) -> Lock:
        with self._guard:
            return self._locks.setdefault(game_id, Lock())

    def seed_game_mode(self, game_id: str, state: dict[str, Any]) -> None:
        with self._lock_for(game_id):
            file = self.files.setdefault(game_id, {"version": 1, "owners": {}})
            file["owners"].setdefault(GAME_MODE_OWNER, {"turns": [], "game": None})
            file["owners"][GAME_MODE_OWNER]["game"] = deepcopy(state)

    def read_game_data(self, game_id: str) -> dict[str, Any] | None:
        with self._lock_for(game_id):
            file = self.files.get(game_id)
            if file is None:
                return None
            owner = file["owners"].get(PRODUCT_OWNER)
            value = owner.get("game") if owner else None
            return deepcopy(value) if value is not None else None

    def save_game_data(self, game_id: str, data: dict[str, Any]) -> None:
        with self._lock_for(game_id):
            self.save_calls[game_id] = self.save_calls.get(game_id, 0) + 1
            if game_id in self.fail_before_write_once:
                self.fail_before_write_once.remove(game_id)
                raise GameDataWriteFailure("FAILED_BEFORE_COMMIT")

            file = deepcopy(
                self.files.get(game_id, {"version": 1, "owners": {}})
            )
            file["owners"].setdefault(
                PRODUCT_OWNER, {"turns": [], "game": None}
            )
            file["owners"][PRODUCT_OWNER]["game"] = deepcopy(data)
            self.files[game_id] = file

            if game_id in self.fail_after_write_once:
                self.fail_after_write_once.remove(game_id)
                raise GameDataWriteFailure("RESPONSE_LOST_AFTER_COMMIT")


class OpeningSessionRepositoryReference:
    """In-memory model of the proposed single-writer Repository contract."""

    def __init__(
        self,
        store: FakeDshGameDataStore,
        *,
        max_bytes: int = DEFAULT_MAX_BYTES,
    ) -> None:
        self.store = store
        self.max_bytes = max_bytes
        self._queues: dict[str, Lock] = {}
        self._guard = Lock()

    def _queue_for(self, game_id: str) -> Lock:
        with self._guard:
            return self._queues.setdefault(game_id, Lock())

    @staticmethod
    def _validate_envelope(record: dict[str, Any]) -> None:
        expected_keys = {
            "storageSchemaVersion",
            "repositoryRevision",
            "resolvedRevisionCounter",
            "openingSession",
            "draft",
            "resolvedSnapshot",
        }
        if set(record) != expected_keys:
            raise RepositoryInvariantError("INVALID_STORAGE_ENVELOPE_KEYS")
        if record.get("storageSchemaVersion") != STORAGE_SCHEMA_VERSION:
            raise RepositoryInvariantError("UNSUPPORTED_STORAGE_SCHEMA")
        revision = record.get("repositoryRevision")
        if type(revision) is not int or revision < 0:
            raise RepositoryInvariantError("INVALID_REPOSITORY_REVISION")
        resolved_counter = record.get("resolvedRevisionCounter")
        if type(resolved_counter) is not int or resolved_counter < 0:
            raise RepositoryInvariantError("INVALID_RESOLVED_REVISION_COUNTER")

        session = record.get("openingSession")
        draft = record.get("draft")
        if session is None:
            if draft is not None or record.get("resolvedSnapshot") is not None or resolved_counter != 0:
                raise RepositoryInvariantError("ORPHANED_OPENING_DATA")
            return
        if not isinstance(session, dict) or not session.get("openingSessionId"):
            raise RepositoryInvariantError("INVALID_OPENING_SESSION")
        if draft is None:
            if session.get("draftRef") is not None:
                raise RepositoryInvariantError("DRAFT_REFERENCE_WITHOUT_DRAFT")
        else:
            if not isinstance(draft, dict):
                raise RepositoryInvariantError("INVALID_DRAFT")
            if draft.get("openingSessionId") != session["openingSessionId"]:
                raise RepositoryInvariantError("DRAFT_SESSION_MISMATCH")
            if type(draft.get("revision")) is not int or draft["revision"] < 1:
                raise RepositoryInvariantError("INVALID_DRAFT_REVISION")
            expected_ref = {
                "draftId": draft.get("draftId"),
                "revision": draft["revision"],
            }
            if session.get("draftRef") != expected_ref:
                raise RepositoryInvariantError("DRAFT_REFERENCE_MISMATCH")

        snapshot = record.get("resolvedSnapshot")
        if snapshot is None:
            if session.get("resolvedRef") is not None:
                raise RepositoryInvariantError("RESOLVED_REFERENCE_WITHOUT_SNAPSHOT")
        else:
            if not isinstance(snapshot, dict):
                raise RepositoryInvariantError("INVALID_RESOLVED_SNAPSHOT")
            if snapshot.get("resolvedRevision") != resolved_counter or resolved_counter < 1:
                raise RepositoryInvariantError("RESOLVED_REVISION_COUNTER_MISMATCH")
            source = snapshot.get("sourceDraft")
            if (
                not isinstance(source, dict)
                or not isinstance(source.get("draftId"), str)
                or type(source.get("draftRevision")) is not int
                or source.get("draftRevision") < 1
            ):
                raise RepositoryInvariantError("INVALID_RESOLVED_SOURCE_DRAFT")
            if (
                not isinstance(draft, dict)
                or source.get("draftId") != draft.get("draftId")
                or source.get("draftRevision") != draft.get("revision")
            ):
                raise RepositoryInvariantError("RESOLVED_SOURCE_DRAFT_MISMATCH")
            expected_resolved_ref = {
                "resolvedSnapshotId": snapshot.get("resolvedSnapshotId"),
                "resolvedRevision": snapshot.get("resolvedRevision"),
                "sourceDraft": deepcopy(snapshot.get("sourceDraft")),
                "resolverVersion": snapshot.get("resolverVersion"),
                "resolvedDigest": snapshot.get("resolvedDigest"),
                "status": snapshot.get("status"),
                "confirmedAt": snapshot.get("confirmedAt"),
            }
            if session.get("resolvedRef") != expected_resolved_ref:
                raise RepositoryInvariantError("RESOLVED_REFERENCE_MISMATCH")

    def read(self, game_id: str) -> dict[str, Any]:
        with self._queue_for(game_id):
            stored = self.store.read_game_data(game_id)
            record = stored if stored is not None else empty_envelope()
            self._validate_envelope(record)
            return deepcopy(record)

    def transact(
        self,
        game_id: str,
        *,
        expected_repository_revision: int,
        expected_opening_session_id: str | None,
        change: Callable[[dict[str, Any]], None],
        draft_write: bool = False,
        expected_draft_revision: int | None = None,
        resolved_write: str | None = None,
        expected_resolved_revision: int | None = None,
    ) -> dict[str, Any]:
        """Apply one trusted server-side change under the per-game queue.

        The change function is internal code, never a browser-supplied patch or
        callback. Draft writes require an expected draft revision; None means
        the caller expects that no Draft exists yet.
        """
        if not game_id or not isinstance(game_id, str):
            raise RepositoryInvariantError("INVALID_GAME_ID")
        if type(expected_repository_revision) is not int:
            raise RepositoryInvariantError("EXPECTED_REPOSITORY_REVISION_REQUIRED")
        if not callable(change):
            raise RepositoryInvariantError("TRUSTED_CHANGE_REQUIRED")
        if resolved_write not in (None, "freeze", "unfreeze"):
            raise RepositoryInvariantError("INVALID_RESOLVED_WRITE_MODE")
        if resolved_write is not None and type(expected_resolved_revision) is not int:
            raise RepositoryInvariantError("EXPECTED_RESOLVED_REVISION_REQUIRED")
        if draft_write and resolved_write == "freeze":
            raise RepositoryInvariantError("DRAFT_AND_FREEZE_MUST_BE_SEPARATE")

        with self._queue_for(game_id):
            stored = self.store.read_game_data(game_id)
            current = stored if stored is not None else empty_envelope()
            self._validate_envelope(current)

            actual_revision = current["repositoryRevision"]
            if actual_revision != expected_repository_revision:
                raise RepositoryRevisionConflict(
                    f"EXPECTED_{expected_repository_revision}_ACTUAL_{actual_revision}"
                )

            session = current["openingSession"]
            actual_session_id = (
                session.get("openingSessionId") if session is not None else None
            )
            if actual_session_id != expected_opening_session_id:
                raise OpeningSessionConflict("OPENING_SESSION_ID_MISMATCH")

            current_draft = current["draft"]
            actual_draft_revision = (
                current_draft.get("revision") if current_draft is not None else None
            )
            if draft_write and actual_draft_revision != expected_draft_revision:
                raise DraftRevisionConflict(
                    f"EXPECTED_{expected_draft_revision}_ACTUAL_{actual_draft_revision}"
                )

            actual_resolved_revision = current["resolvedRevisionCounter"]
            if resolved_write is not None and actual_resolved_revision != expected_resolved_revision:
                raise RepositoryRevisionConflict(
                    f"EXPECTED_RESOLVED_{expected_resolved_revision}_ACTUAL_{actual_resolved_revision}"
                )
            if draft_write and current["resolvedSnapshot"] is not None and resolved_write != "unfreeze":
                raise RepositoryInvariantError("DRAFT_FROZEN")

            candidate = deepcopy(current)
            before_draft = deepcopy(current_draft)
            before_snapshot = deepcopy(current["resolvedSnapshot"])
            before_resolved_ref = deepcopy((current.get("openingSession") or {}).get("resolvedRef"))
            change(candidate)

            candidate_session = candidate.get("openingSession")
            candidate_session_id = (
                candidate_session.get("openingSessionId")
                if isinstance(candidate_session, dict)
                else None
            )
            if candidate_session_id is None:
                raise RepositoryInvariantError("SESSION_REQUIRED_AFTER_MUTATION")
            if actual_session_id is not None and candidate_session_id != actual_session_id:
                raise OpeningSessionConflict("SESSION_ID_IS_IMMUTABLE")

            if draft_write:
                draft = candidate.get("draft")
                if not isinstance(draft, dict):
                    raise RepositoryInvariantError("DRAFT_REQUIRED_AFTER_DRAFT_WRITE")
                next_draft_revision = (
                    1 if actual_draft_revision is None else actual_draft_revision + 1
                )
                draft["revision"] = next_draft_revision
                draft["openingSessionId"] = candidate_session_id
                candidate_session["draftRef"] = {
                    "draftId": draft.get("draftId"),
                    "revision": next_draft_revision,
                }
            elif candidate.get("draft") != before_draft:
                raise RepositoryInvariantError(
                    "DRAFT_CHANGE_REQUIRES_DRAFT_REVISION_CHECK"
                )

            if resolved_write == "freeze":
                if before_snapshot is not None:
                    raise RepositoryInvariantError("RESOLVED_SNAPSHOT_ALREADY_FROZEN")
                snapshot = candidate.get("resolvedSnapshot")
                draft = candidate.get("draft")
                source = snapshot.get("sourceDraft") if isinstance(snapshot, dict) else None
                if (not isinstance(draft, dict) or not isinstance(source, dict)
                    or source.get("draftId") != draft.get("draftId")
                    or source.get("draftRevision") != draft.get("revision")):
                    raise RepositoryInvariantError("RESOLVED_SOURCE_DRAFT_MISMATCH")
                next_resolved_revision = actual_resolved_revision + 1
                snapshot["resolvedRevision"] = next_resolved_revision
                candidate["resolvedRevisionCounter"] = next_resolved_revision
                candidate_session["resolvedRef"] = {
                    "resolvedSnapshotId": snapshot.get("resolvedSnapshotId"),
                    "resolvedRevision": next_resolved_revision,
                    "sourceDraft": deepcopy(source),
                    "resolverVersion": snapshot.get("resolverVersion"),
                    "resolvedDigest": snapshot.get("resolvedDigest"),
                    "status": snapshot.get("status"),
                    "confirmedAt": snapshot.get("confirmedAt"),
                }
            elif resolved_write == "unfreeze":
                if before_snapshot is None:
                    raise RepositoryInvariantError("NO_RESOLVED_SNAPSHOT_TO_UNFREEZE")
                candidate["resolvedSnapshot"] = None
                candidate["resolvedRevisionCounter"] = actual_resolved_revision
                candidate_session["resolvedRef"] = None
            elif candidate.get("resolvedSnapshot") != before_snapshot or candidate_session.get("resolvedRef") != before_resolved_ref:
                raise RepositoryInvariantError("RESOLVED_CHANGE_REQUIRES_REVISION_CHECK")

            candidate["repositoryRevision"] = actual_revision + 1
            self._validate_envelope(candidate)
            measured_bytes = serialized_json_bytes(candidate)
            if measured_bytes > self.max_bytes:
                raise GameDataTooLarge(measured_bytes, self.max_bytes)

            try:
                self.store.save_game_data(game_id, candidate)
            except GameDataWriteFailure as error:
                # A transport error can arrive after the host has durably saved.
                observed = self.store.read_game_data(game_id)
                if observed == candidate:
                    return deepcopy(candidate)
                if observed == current:
                    raise
                raise GameDataWriteFailure("WRITE_OUTCOME_UNVERIFIED") from error

            observed = self.store.read_game_data(game_id)
            if observed != candidate:
                raise GameDataWriteFailure("READBACK_MISMATCH")
            return deepcopy(observed)


class OpeningSessionRepositoryReferenceTests(unittest.TestCase):
    def test_repository_read_rejects_snapshot_bound_to_stale_draft(self):
        repository, _ = self.repository_with_frozen_snapshot()
        stored = repository.store.read_game_data("game_001")
        stale_source = {"draftId": "draft_001", "draftRevision": 2}
        stored["resolvedSnapshot"]["sourceDraft"] = deepcopy(stale_source)
        stored["openingSession"]["resolvedRef"]["sourceDraft"] = deepcopy(stale_source)
        repository.store.save_game_data("game_001", stored)
        before_calls = repository.store.save_calls.get("game_001", 0)

        with self.assertRaisesRegex(
            RepositoryInvariantError, "RESOLVED_SOURCE_DRAFT_MISMATCH"
        ):
            repository.read("game_001")
        self.assertEqual(repository.store.save_calls.get("game_001", 0), before_calls)

    def test_resolved_snapshot_unfreeze_preserves_revision_counter(self):
        repository, coordinator = self.repository_with_frozen_snapshot()
        value = repository.transact(
            "game_001",
            expected_repository_revision=3,
            expected_opening_session_id="os_001",
            resolved_write="unfreeze",
            expected_resolved_revision=1,
            change=lambda record: record["openingSession"].update(status="editing"),
        )
        self.assertEqual(value["repositoryRevision"], 4)
        self.assertEqual(value["resolvedRevisionCounter"], 1)
        self.assertIsNone(value["resolvedSnapshot"])
        self.assertIsNone(value["openingSession"]["resolvedRef"])

    def test_refreeze_after_edit_uses_next_resolved_revision(self):
        repository, coordinator = self.repository_with_frozen_snapshot()
        reopened = repository.transact(
            "game_001",
            expected_repository_revision=3,
            expected_opening_session_id="os_001",
            draft_write=True,
            expected_draft_revision=1,
            resolved_write="unfreeze",
            expected_resolved_revision=1,
            change=lambda record: record["draft"]["customData"].update(note="reopened"),
        )
        frozen = repository.transact(
            "game_001",
            expected_repository_revision=4,
            expected_opening_session_id="os_001",
            resolved_write="freeze",
            expected_resolved_revision=1,
            change=lambda record: record.update(
                resolvedSnapshot=sample_snapshot("draft_001", 2)
            ),
        )
        self.assertEqual(reopened["draft"]["revision"], 2)
        self.assertEqual(frozen["repositoryRevision"], 5)
        self.assertEqual(frozen["resolvedRevisionCounter"], 2)
        self.assertEqual(frozen["resolvedSnapshot"]["resolvedRevision"], 2)
        self.assertEqual(frozen["openingSession"]["resolvedRef"]["resolvedRevision"], 2)

    def repository_with_frozen_snapshot(self):
        store = FakeDshGameDataStore()
        store.seed_game_mode(
            "game_001",
            {"revision": 4, "cursor": 0, "frames": [{"state": {"phase": "opening_pending"}}]},
        )
        repository = OpeningSessionRepositoryReference(store)
        session = sample_session()
        session["draftRef"] = {"draftId": "draft_001", "revision": 1}
        draft = sample_draft()
        snapshot = sample_snapshot()
        snapshot["resolvedRevision"] = 1
        session["resolvedRef"] = {
            "resolvedSnapshotId": snapshot["resolvedSnapshotId"],
            "resolvedRevision": 1,
            "sourceDraft": deepcopy(snapshot["sourceDraft"]),
            "resolverVersion": snapshot["resolverVersion"],
            "resolvedDigest": snapshot["resolvedDigest"],
            "status": snapshot["status"],
            "confirmedAt": snapshot["confirmedAt"],
        }
        record = empty_envelope()
        record.update(
            repositoryRevision=3,
            resolvedRevisionCounter=1,
            openingSession=session,
            draft=draft,
            resolvedSnapshot=snapshot,
        )
        store.save_game_data("game_001", record)
        return repository, None

    def setUp(self) -> None:
        self.store = FakeDshGameDataStore()
        self.store.seed_game_mode(
            "game_001",
            {"revision": 4, "cursor": 0, "frames": [{"state": {"phase": "opening_pending"}}]},
        )
        self.repository = OpeningSessionRepositoryReference(self.store)
        self.seed_session()

    def seed_session(self) -> None:
        record = empty_envelope()
        record["repositoryRevision"] = 1
        record["openingSession"] = sample_session()
        record["draft"] = sample_draft()
        record["openingSession"]["draftRef"] = {
            "draftId": "draft_001",
            "revision": 1,
        }
        self.store.save_game_data("game_001", record)

    def test_missing_game_data_reads_as_empty_without_persisting(self):
        record = self.repository.read("new_game")
        self.assertEqual(record, empty_envelope())
        self.assertEqual(self.store.save_calls.get("new_game", 0), 0)

    def test_first_session_creation_requires_empty_session_and_current_revision(self):
        store = FakeDshGameDataStore()
        repo = OpeningSessionRepositoryReference(store)
        created = repo.transact(
            "new_game",
            expected_repository_revision=0,
            expected_opening_session_id=None,
            change=lambda value: value.update(
                openingSession=sample_session("os_new")
            ),
        )
        self.assertEqual(created["repositoryRevision"], 1)
        self.assertEqual(created["openingSession"]["openingSessionId"], "os_new")

    def test_repository_revision_increments_for_every_committed_owner_write(self):
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            change=lambda value: value["openingSession"].update(status="paused"),
        )
        self.assertEqual(result["repositoryRevision"], 2)
        self.assertEqual(result["openingSession"]["status"], "paused")

    def test_stale_repository_revision_is_rejected_before_host_save(self):
        before_calls = self.store.save_calls["game_001"]
        with self.assertRaises(RepositoryRevisionConflict):
            self.repository.transact(
                "game_001",
                expected_repository_revision=0,
                expected_opening_session_id="os_001",
                change=lambda value: value["openingSession"].update(status="paused"),
            )
        self.assertEqual(self.store.save_calls["game_001"], before_calls)

    def test_stale_opening_session_id_is_rejected(self):
        with self.assertRaises(OpeningSessionConflict):
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_old",
                change=lambda value: value["openingSession"].update(status="paused"),
            )

    def test_stale_draft_revision_is_rejected_before_host_save(self):
        before_calls = self.store.save_calls["game_001"]
        with self.assertRaises(DraftRevisionConflict):
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_001",
                draft_write=True,
                expected_draft_revision=0,
                change=lambda value: value["draft"]["customData"].update(note="new"),
            )
        self.assertEqual(self.store.save_calls["game_001"], before_calls)

    def test_successful_draft_write_increments_only_draft_revision_once(self):
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            draft_write=True,
            expected_draft_revision=1,
            change=lambda value: value["draft"]["customData"].update(note="edited"),
        )
        self.assertEqual(result["repositoryRevision"], 2)
        self.assertEqual(result["draft"]["revision"], 2)
        self.assertEqual(
            result["openingSession"]["draftRef"],
            {"draftId": "draft_001", "revision": 2},
        )

    def test_session_only_write_does_not_change_draft_revision_or_content(self):
        before = self.repository.read("game_001")
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            change=lambda value: value["openingSession"].update(status="paused"),
        )
        self.assertEqual(result["draft"], before["draft"])
        self.assertEqual(result["draft"]["revision"], 1)
        self.assertEqual(result["repositoryRevision"], 2)

    def test_non_draft_mutation_cannot_silently_change_draft(self):
        with self.assertRaises(RepositoryInvariantError):
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_001",
                change=lambda value: value["draft"]["customData"].update(note="bypass"),
            )

    def test_product_owner_write_preserves_host_game_mode_owner(self):
        before = deepcopy(
            self.store.files["game_001"]["owners"][GAME_MODE_OWNER]["game"]
        )
        self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            change=lambda value: value["openingSession"].update(status="paused"),
        )
        after = self.store.files["game_001"]["owners"][GAME_MODE_OWNER]["game"]
        self.assertEqual(after, before)

    def test_utf8_budget_counts_multibyte_characters(self):
        ascii_value = serialized_json_bytes({"text": "abc"})
        unicode_value = serialized_json_bytes({"text": "汉😀"})
        self.assertEqual(ascii_value, len(b'{"text":"abc"}'))
        self.assertEqual(unicode_value, len('{"text":"汉😀"}'.encode("utf-8")))
        self.assertGreater(unicode_value, len('{"text":"汉😀"}'))

    def test_exact_byte_limit_is_accepted(self):
        current = self.repository.read("game_001")
        candidate = deepcopy(current)
        candidate["draft"]["customData"]["padding"] = ""
        candidate["draft"]["revision"] = 2
        candidate["openingSession"]["draftRef"]["revision"] = 2
        candidate["repositoryRevision"] = 2
        base_size = serialized_json_bytes(candidate)
        padding = "x" * (DEFAULT_MAX_BYTES - base_size)
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            draft_write=True,
            expected_draft_revision=1,
            change=lambda value: value["draft"]["customData"].update(padding=padding),
        )
        self.assertEqual(serialized_json_bytes(result), DEFAULT_MAX_BYTES)

    def test_one_byte_over_budget_is_rejected_before_host_save(self):
        current = self.repository.read("game_001")
        candidate = deepcopy(current)
        candidate["draft"]["customData"]["padding"] = ""
        candidate["draft"]["revision"] = 2
        candidate["openingSession"]["draftRef"]["revision"] = 2
        candidate["repositoryRevision"] = 2
        base_size = serialized_json_bytes(candidate)
        padding = "x" * (DEFAULT_MAX_BYTES - base_size + 1)
        before = self.repository.read("game_001")
        before_calls = self.store.save_calls["game_001"]
        with self.assertRaises(GameDataTooLarge) as caught:
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_001",
                draft_write=True,
                expected_draft_revision=1,
                change=lambda value: value["draft"]["customData"].update(padding=padding),
            )
        self.assertEqual(caught.exception.measured_bytes, DEFAULT_MAX_BYTES + 1)
        self.assertEqual(self.repository.read("game_001"), before)
        self.assertEqual(self.store.save_calls["game_001"], before_calls)

    def test_non_json_values_are_rejected_before_host_save(self):
        before_calls = self.store.save_calls["game_001"]
        with self.assertRaises(InvalidJsonData):
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_001",
                change=lambda value: value["openingSession"].update(debug=Ellipsis),
            )
        self.assertEqual(self.store.save_calls["game_001"], before_calls)

    def test_failure_before_host_commit_preserves_previous_valid_record(self):
        before = self.repository.read("game_001")
        self.store.fail_before_write_once.add("game_001")
        with self.assertRaises(GameDataWriteFailure):
            self.repository.transact(
                "game_001",
                expected_repository_revision=1,
                expected_opening_session_id="os_001",
                change=lambda value: value["openingSession"].update(status="paused"),
            )
        self.assertEqual(self.repository.read("game_001"), before)

    def test_response_lost_after_host_commit_is_resolved_by_readback(self):
        self.store.fail_after_write_once.add("game_001")
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            change=lambda value: value["openingSession"].update(status="paused"),
        )
        self.assertEqual(result["repositoryRevision"], 2)
        self.assertEqual(self.repository.read("game_001"), result)

    def test_same_revision_concurrent_writers_allow_only_one_commit(self):
        barrier = Barrier(3)
        results: list[str] = []
        result_lock = Lock()

        def writer(status: str) -> None:
            barrier.wait()
            try:
                self.repository.transact(
                    "game_001",
                    expected_repository_revision=1,
                    expected_opening_session_id="os_001",
                    change=lambda value: value["openingSession"].update(status=status),
                )
                outcome = "committed"
            except RepositoryRevisionConflict:
                outcome = "conflict"
            with result_lock:
                results.append(outcome)

        threads = [
            Thread(target=writer, args=("paused-a",)),
            Thread(target=writer, args=("paused-b",)),
        ]
        for thread in threads:
            thread.start()
        barrier.wait()
        for thread in threads:
            thread.join()

        self.assertCountEqual(results, ["committed", "conflict"])
        self.assertEqual(self.repository.read("game_001")["repositoryRevision"], 2)
        self.assertEqual(self.store.save_calls["game_001"], 2)  # seed + winner

    def test_revision_conflict_does_not_poison_next_write(self):
        with self.assertRaises(RepositoryRevisionConflict):
            self.repository.transact(
                "game_001",
                expected_repository_revision=0,
                expected_opening_session_id="os_001",
                change=lambda value: value["openingSession"].update(status="stale"),
            )
        result = self.repository.transact(
            "game_001",
            expected_repository_revision=1,
            expected_opening_session_id="os_001",
            change=lambda value: value["openingSession"].update(status="active"),
        )
        self.assertEqual(result["repositoryRevision"], 2)


if __name__ == "__main__":
    unittest.main()
