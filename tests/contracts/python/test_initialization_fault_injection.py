"""Test-double fault injection for the Phase 5.3 per-game owner commit protocol.

The fake mirrors DSH's shared per-game JSON document: product Session data and
the reserved @tavern/game-mode journal occupy separate owner partitions. It
does not connect to DSH-Tavern or prove real persistence integration.
"""
from __future__ import annotations

from copy import deepcopy
from threading import RLock, Thread
import unittest
from typing import Any

from test_initialization_request_receipt import (
    attempt_record,
    pending_game_mode,
    playable_game_mode,
    recovery_decision,
    request_decision,
    session_record,
    valid_receipt,
    valid_request,
)


class RepositoryWriteFailure(RuntimeError):
    pass


class GameModeReadFailure(RuntimeError):
    pass


class DefiniteAdvanceRejection(RuntimeError):
    """GameMode definitively rejected the action before committing a frame."""


class UnknownAdvanceOutcome(RuntimeError):
    """The frame may have committed, but the caller did not receive the result."""


class GameModeWriteFailure(RuntimeError):
    """The host could not persist the next GameMode state frame."""


class FakePerGameDocument:
    """One durable per-game JSON document containing multiple owner partitions."""

    SESSION_OWNER = "test-product-two"
    GAME_MODE_OWNER = "@tavern/game-mode"

    def __init__(self, request: dict[str, Any]) -> None:
        session = session_record(request, attempt_status="submitting")
        session["initializationAttempt"] = None

        pending = pending_game_mode()
        pending["receipt"] = None
        pending["runtimeEntities"] = {}
        mode_document = {
            "key": "test-product-two:life-simulation",
            "version": 1,
            "revision": 1,
            "cursor": 0,
            "frames": [{
                "id": "frame_create",
                "actionId": "create-action",
                "state": pending,
                "events": [],
            }],
        }
        self.owners: dict[str, dict[str, Any]] = {
            self.SESSION_OWNER: {"turns": [], "game": session},
            self.GAME_MODE_OWNER: {"turns": [], "game": mode_document},
        }
        self.file_lock = RLock()
        self.game_lock = RLock()
        self.fail_once: set[str] = set()
        self.write_log: list[str] = []

    def snapshot(self) -> dict[str, Any]:
        with self.file_lock:
            return {"version": 1, "owners": deepcopy(self.owners)}


class FakePerGameRepository:
    def __init__(self, request: dict[str, Any], document: FakePerGameDocument) -> None:
        self.document = document
        self.record = document.owners[FakePerGameDocument.SESSION_OWNER]["game"]
        self._lock = document.file_lock
        self.fail_once = document.fail_once
        self.write_log = document.write_log

    @property
    def game_lock(self) -> RLock:
        return self.document.game_lock

    def _fail_if_requested(self, operation: str) -> None:
        if operation in self.fail_once:
            self.fail_once.remove(operation)
            raise RepositoryWriteFailure(operation)

    def get_attempt(self) -> dict[str, Any] | None:
        with self._lock:
            value = self.record.get("initializationAttempt")
            return deepcopy(value) if value is not None else None

    def save_attempt(self, request: dict[str, Any], status: str) -> None:
        operation = f"attempt:{status}"
        self._fail_if_requested(operation)
        with self._lock:
            self.record["initializationAttempt"] = attempt_record(request, status)
            self.write_log.append(operation)

    def set_attempt_status(self, status: str) -> None:
        operation = f"attempt-status:{status}"
        self._fail_if_requested(operation)
        with self._lock:
            attempt = self.record.get("initializationAttempt")
            if attempt is None:
                raise RepositoryWriteFailure("NO_INITIALIZATION_ATTEMPT")
            attempt["status"] = status
            self.write_log.append(operation)

    def save_runtime_link(self, game_id: str) -> None:
        self._fail_if_requested("runtime-link")
        with self._lock:
            self.record["runtimeLink"] = {"gameId": game_id}
            self.record["status"] = "runtime_linked"
            self.write_log.append("runtime-link")

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            return deepcopy(self.record)


class FakeGameMode:
    """One atomic state-frame commit containing playable + Receipt + entities."""

    def __init__(self, request: dict[str, Any], document: FakePerGameDocument) -> None:
        self.document = document
        self.mode_record = document.owners[FakePerGameDocument.GAME_MODE_OWNER]["game"]
        self._lock = document.file_lock
        self.fail_once = document.fail_once
        self.state = self.mode_record["frames"][self.mode_record["cursor"]]["state"]
        self.receipt: dict[str, Any] | None = self.state["receipt"]
        self.runtime_entities: dict[str, dict[str, Any]] = self.state["runtimeEntities"]
        self.advance_calls = 0
        self.provider_calls = 0
        self.frames = self.mode_record["frames"]
        self.reject_before_commit = False
        self.drop_response_after_commit = False
        self.fail_reads = False

    def read(self) -> dict[str, Any]:
        with self._lock:
            if self.fail_reads:
                raise GameModeReadFailure("GAME_MODE_READ_UNAVAILABLE")
            state = deepcopy(self.state)
            state["receipt"] = deepcopy(self.receipt)
            state["runtimeEntities"] = deepcopy(self.runtime_entities)
            return state

    def advance(
        self,
        request: dict[str, Any],
        receipt: dict[str, Any],
        entity_registry: dict[str, dict[str, Any]],
        *,
        action_id: str,
    ) -> dict[str, Any]:
        with self._lock:
            self.advance_calls += 1
            # Match the host: an already accepted actionId is deduped before
            # provider execution and before checking the now-stale revision.
            if action_id and any(frame["actionId"] == action_id for frame in self.frames):
                return deepcopy(self.receipt)
            if self.state["lifecycle"]["phase"] == "playable":
                if (
                    self.receipt is not None
                    and self.receipt.get("initialization") == receipt.get("initialization")
                ):
                    return deepcopy(self.receipt)
                raise DefiniteAdvanceRejection("INITIALIZATION_ALREADY_APPLIED")
            if self.reject_before_commit:
                raise DefiniteAdvanceRejection("PROVIDER_VALIDATION_REJECTED")
            if request.get("openingSessionId") != self.state.get("openingSessionId"):
                raise DefiniteAdvanceRejection("OPENING_SESSION_MISMATCH")

            self.provider_calls += 1
            # The host writes the complete next journal into the reserved owner
            # partition of the same per-game document. A failed update leaves the
            # previous pending frame and the Session owner's submitting record intact.
            if "game-mode:advance" in self.fail_once:
                self.fail_once.remove("game-mode:advance")
                raise GameModeWriteFailure("game-mode:advance")
            next_state = deepcopy(self.state)
            next_receipt = deepcopy(receipt)
            next_entities = deepcopy(entity_registry)
            next_state["lifecycle"]["phase"] = "playable"
            next_state["receipt"] = deepcopy(next_receipt)
            next_state["runtimeEntities"] = deepcopy(next_entities)
            self.frames.append({
                "id": "frame_initialize",
                "actionId": action_id,
                "state": next_state,
                "events": [],
            })
            self.mode_record["cursor"] = len(self.frames) - 1
            self.mode_record["revision"] += 1
            self.state = next_state
            self.receipt = next_receipt
            self.runtime_entities = next_entities
            if self.drop_response_after_commit:
                self.drop_response_after_commit = False
                raise UnknownAdvanceOutcome("ADVANCE_COMMITTED_BUT_RESPONSE_LOST")
            return deepcopy(self.receipt)


class InitializationCoordinatorTestDouble:
    def __init__(
        self,
        repository: FakePerGameRepository,
        game_mode: FakeGameMode,
        request: dict[str, Any],
        receipt: dict[str, Any],
        *,
        game_id: str = "game_current",
        snapshot_frozen: bool = True,
    ) -> None:
        self.repository = repository
        self.game_mode = game_mode
        self.request = request
        self.receipt = receipt
        self.game_id = game_id
        self.snapshot_frozen = snapshot_frozen
        self.runtime_entities = {"person_001": {"kind": "person"}}

    def _recover_locked(self) -> str:
        try:
            state = self.game_mode.read()
        except GameModeReadFailure:
            return "WAIT_FOR_GAME_MODE"

        decision = recovery_decision(
            state,
            state.get("receipt"),
            self.repository.snapshot(),
            current_game_id=self.game_id,
        )
        result = decision["decision"]
        if result == "REPAIR_RUNTIME_LINK":
            self.repository.set_attempt_status("succeeded")
            self.repository.save_runtime_link(self.game_id)
            return "COMPLETED"
        if result == "NO_OP_ALREADY_LINKED":
            return "ALREADY_COMPLETED"
        if result == "RESUME_SAME_REQUEST":
            return "RETRY_SAME_REQUEST"
        if result == "NO_ACTION":
            return "NO_ACTION"
        return result

    def submit(self, *, stop_after_submitting: bool = False) -> str:
        with self.repository.game_lock:
            try:
                state = self.game_mode.read()
            except GameModeReadFailure:
                return "WAIT_FOR_GAME_MODE"

            receipt = state.get("receipt")
            attempt = self.repository.get_attempt()
            decision = request_decision(
                state,
                receipt,
                attempt,
                self.request,
                snapshot_frozen=self.snapshot_frozen,
            )
            if decision["decision"] == "ALREADY_COMPLETED":
                return self._recover_locked()
            if decision["decision"] == "BLOCKED":
                return decision["reason"]

            if attempt is None:
                self.repository.save_attempt(self.request, "prepared")
                attempt = self.repository.get_attempt()

            if attempt is not None and attempt.get("status") == "prepared":
                # Must persist the dispatch intent before invoking GameMode.
                self.repository.save_attempt(self.request, "submitting")

            if stop_after_submitting:
                return "INTERRUPTED_BEFORE_ADVANCE"

            try:
                self.game_mode.advance(
                    self.request,
                    self.receipt,
                    self.runtime_entities,
                    action_id=self.request["gameModeActionId"],
                )
            except UnknownAdvanceOutcome:
                # Leave the durable submitting record alone; recovery reads the authority.
                return "OUTCOME_UNKNOWN"
            except DefiniteAdvanceRejection:
                self.repository.set_attempt_status("rejected")
                return "REJECTED"

            return self._recover_locked()

    def recover(self) -> str:
        with self.repository.game_lock:
            return self._recover_locked()


def harness() -> tuple[
    FakePerGameRepository,
    FakeGameMode,
    InitializationCoordinatorTestDouble,
]:
    request = valid_request()
    receipt = valid_receipt(request)
    document = FakePerGameDocument(request)
    repository = FakePerGameRepository(request, document)
    game_mode = FakeGameMode(request, document)
    coordinator = InitializationCoordinatorTestDouble(
        repository, game_mode, request, receipt
    )
    return repository, game_mode, coordinator


class InitializationFaultInjectionTests(unittest.TestCase):
    def test_session_and_game_mode_use_separate_owners_in_one_per_game_document(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(coordinator.submit(), "COMPLETED")

        saved = repository.document.snapshot()
        owners = saved["owners"]
        self.assertIn(FakePerGameDocument.SESSION_OWNER, owners)
        self.assertIn(FakePerGameDocument.GAME_MODE_OWNER, owners)
        self.assertEqual(
            owners[FakePerGameDocument.SESSION_OWNER]["game"]["runtimeLink"],
            {"gameId": "game_current"},
        )
        mode_document = owners[FakePerGameDocument.GAME_MODE_OWNER]["game"]
        committed_state = mode_document["frames"][mode_document["cursor"]]["state"]
        self.assertEqual(committed_state["lifecycle"]["phase"], "playable")
        self.assertEqual(committed_state["receipt"], game_mode.receipt)

    def test_game_mode_frame_write_failure_keeps_previous_frame_and_can_retry(self):
        repository, game_mode, coordinator = harness()
        game_mode.fail_once.add("game-mode:advance")

        with self.assertRaises(GameModeWriteFailure):
            coordinator.submit()

        self.assertEqual(repository.get_attempt()["status"], "submitting")
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "opening_pending")
        self.assertIsNone(game_mode.read()["receipt"])
        self.assertEqual(len(game_mode.frames), 1)

        self.assertEqual(coordinator.submit(), "COMPLETED")
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "playable")
        self.assertEqual(len(game_mode.frames), 2)


    def test_prepared_write_failure_never_calls_game_mode_advance(self):
        repository, game_mode, coordinator = harness()
        repository.fail_once.add("attempt:prepared")
        with self.assertRaises(RepositoryWriteFailure):
            coordinator.submit()
        self.assertEqual(game_mode.advance_calls, 0)
        self.assertIsNone(repository.get_attempt())

    def test_submitting_write_failure_never_calls_game_mode_advance(self):
        repository, game_mode, coordinator = harness()
        repository.fail_once.add("attempt:submitting")
        with self.assertRaises(RepositoryWriteFailure):
            coordinator.submit()
        self.assertEqual(game_mode.advance_calls, 0)
        self.assertEqual(repository.get_attempt()["status"], "prepared")
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "opening_pending")

    def test_snapshot_must_be_frozen_before_any_request_record_is_written(self):
        repository, game_mode, coordinator = harness()
        coordinator.snapshot_frozen = False
        self.assertEqual(coordinator.submit(), "RESOLVED_SNAPSHOT_NOT_FOUND")
        self.assertIsNone(repository.get_attempt())
        self.assertEqual(game_mode.advance_calls, 0)

    def test_interruption_after_submitting_resumes_with_the_same_request(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(
            coordinator.submit(stop_after_submitting=True),
            "INTERRUPTED_BEFORE_ADVANCE",
        )
        original_id = repository.get_attempt()["initializationRequestId"]
        original_action_id = repository.get_attempt()["gameModeActionId"]
        self.assertEqual(game_mode.advance_calls, 0)
        self.assertEqual(coordinator.submit(), "COMPLETED")
        self.assertEqual(repository.get_attempt()["initializationRequestId"], original_id)
        self.assertEqual(repository.get_attempt()["gameModeActionId"], original_action_id)
        self.assertEqual(game_mode.advance_calls, 1)

    def test_deterministic_advance_rejection_marks_attempt_rejected_without_receipt(self):
        repository, game_mode, coordinator = harness()
        game_mode.reject_before_commit = True
        self.assertEqual(coordinator.submit(), "REJECTED")
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "opening_pending")
        self.assertIsNone(game_mode.read()["receipt"])
        self.assertEqual(repository.get_attempt()["status"], "rejected")

    def test_rejected_attempt_is_not_automatically_retried(self):
        repository, game_mode, coordinator = harness()
        game_mode.reject_before_commit = True
        coordinator.submit()
        game_mode.reject_before_commit = False
        self.assertEqual(coordinator.submit(), "INITIALIZATION_ATTEMPT_REJECTED")
        self.assertEqual(game_mode.advance_calls, 1)

    def test_game_mode_commit_with_lost_response_repairs_index_without_reinitializing(self):
        repository, game_mode, coordinator = harness()
        game_mode.drop_response_after_commit = True
        self.assertEqual(coordinator.submit(), "OUTCOME_UNKNOWN")
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "playable")
        self.assertIsNotNone(game_mode.read()["receipt"])
        self.assertIsNone(repository.snapshot()["runtimeLink"])
        self.assertEqual(coordinator.recover(), "COMPLETED")
        self.assertEqual(repository.snapshot()["runtimeLink"], {"gameId": "game_current"})
        self.assertEqual(game_mode.advance_calls, 1)

    def test_runtime_link_write_failure_is_repaired_from_existing_receipt(self):
        repository, game_mode, coordinator = harness()
        repository.fail_once.add("runtime-link")
        with self.assertRaises(RepositoryWriteFailure):
            coordinator.submit()
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "playable")
        self.assertEqual(repository.get_attempt()["status"], "succeeded")
        self.assertIsNone(repository.snapshot()["runtimeLink"])
        self.assertEqual(coordinator.recover(), "COMPLETED")
        self.assertEqual(game_mode.advance_calls, 1)

    def test_replay_after_success_returns_completed_without_second_advance(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(coordinator.submit(), "COMPLETED")
        self.assertEqual(coordinator.submit(), "ALREADY_COMPLETED")
        self.assertEqual(game_mode.advance_calls, 1)

    def test_same_host_action_id_is_deduped_before_provider_execution(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(coordinator.submit(), "COMPLETED")
        result = game_mode.advance(
            coordinator.request,
            coordinator.receipt,
            coordinator.runtime_entities,
            action_id=coordinator.request["gameModeActionId"],
        )
        self.assertEqual(result, game_mode.receipt)
        self.assertEqual(game_mode.advance_calls, 2)
        self.assertEqual(game_mode.provider_calls, 1)
        self.assertEqual(len(game_mode.frames), 2, "the journal contains the initial pending frame and one accepted advance")

    def test_same_request_id_with_changed_digest_is_rejected_before_advance(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(coordinator.submit(stop_after_submitting=True), "INTERRUPTED_BEFORE_ADVANCE")
        coordinator.request["resolvedDigest"] = "sha256:" + "b" * 64
        self.assertEqual(coordinator.submit(), "INITIALIZATION_REQUEST_CONFLICT")
        self.assertEqual(game_mode.advance_calls, 0)

    def test_unreadable_game_mode_never_authorizes_new_initialization(self):
        repository, game_mode, coordinator = harness()
        game_mode.fail_reads = True
        self.assertEqual(coordinator.submit(), "WAIT_FOR_GAME_MODE")
        self.assertIsNone(repository.get_attempt())
        self.assertEqual(game_mode.advance_calls, 0)

    def test_fork_copied_runtime_link_is_repointed_without_reinitializing(self):
        repository, game_mode, coordinator = harness()
        self.assertEqual(coordinator.submit(), "COMPLETED")
        repository.record["runtimeLink"] = {"gameId": "game_source"}
        coordinator.game_id = "game_branch"
        before_receipt = deepcopy(game_mode.receipt)
        self.assertEqual(coordinator.recover(), "COMPLETED")
        self.assertEqual(repository.snapshot()["runtimeLink"], {"gameId": "game_branch"})
        self.assertEqual(game_mode.receipt, before_receipt)
        self.assertEqual(game_mode.advance_calls, 1)

    def test_same_request_concurrent_submission_commits_only_one_game_mode_frame(self):
        repository, game_mode, coordinator = harness()
        results: list[str] = []

        def submit() -> None:
            results.append(coordinator.submit())

        threads = [Thread(target=submit), Thread(target=submit)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()

        self.assertCountEqual(results, ["COMPLETED", "ALREADY_COMPLETED"])
        self.assertEqual(game_mode.advance_calls, 1)
        self.assertEqual(game_mode.read()["lifecycle"]["phase"], "playable")

