"""Tests for analytics data models."""

from typing import Any

import pytest
from pydantic import ValidationError

from worksphere_analytics.models import (
    ActivityEvent,
    TaskPriority,
    TaskSnapshot,
    TaskStatus,
)


def task_payload() -> dict[str, Any]:
    return {
        "id": "11111111-1111-4111-8111-111111111111",
        "organizationId": ("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
        "projectId": ("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
        "createdByMembershipId": ("cccccccc-cccc-4ccc-8ccc-cccccccccccc"),
        "title": "Implement login",
        "status": "TODO",
        "priority": "HIGH",
        "version": 1,
        "createdAt": "2026-11-25T09:00:00Z",
        "updatedAt": "2026-11-25T09:00:00Z",
    }


def activity_payload() -> dict[str, Any]:
    return {
        "id": "44444444-4444-4444-8444-444444444444",
        "organizationId": ("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
        "projectId": ("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"),
        "taskId": ("11111111-1111-4111-8111-111111111111"),
        "eventType": "TASK_CREATED",
        "entityType": "TASK",
        "entityId": ("11111111-1111-4111-8111-111111111111"),
        "eventKey": "task-created-1",
        "createdAt": "2026-11-25T09:00:00Z",
    }


def test_valid_task() -> None:
    task = TaskSnapshot.model_validate(task_payload())

    assert task.status == TaskStatus.TODO
    assert task.priority == TaskPriority.HIGH
    assert task.version == 1


def test_optional_task_fields() -> None:
    task = TaskSnapshot.model_validate(task_payload())

    assert task.assignee_membership_id is None
    assert task.due_date is None
    assert task.completed_at is None


@pytest.mark.parametrize(
    "status",
    [
        "TODO",
        "IN_PROGRESS",
        "IN_REVIEW",
        "BLOCKED",
        "CANCELLED",
    ],
)
def test_valid_noncompleted_statuses(status: str) -> None:
    payload = task_payload()
    payload["status"] = status

    task = TaskSnapshot.model_validate(payload)

    assert task.status.value == status


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("id", "invalid-uuid"),
        ("organizationId", "invalid-uuid"),
        ("projectId", "invalid-uuid"),
        ("status", "UNKNOWN"),
        ("priority", "UNKNOWN"),
        ("title", ""),
        ("title", "   "),
        ("title", "x" * 201),
        ("version", 0),
        ("version", -1),
        ("createdAt", "2026-11-25T09:00:00"),
        ("updatedAt", "invalid-date"),
        ("dueDate", "invalid-date"),
        ("unexpectedField", True),
    ],
)
def test_invalid_task_fields(
    field: str,
    value: Any,
) -> None:
    payload = task_payload()
    payload[field] = value

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_completed_task_requires_timestamp() -> None:
    payload = task_payload()
    payload["status"] = "COMPLETED"

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_valid_completed_task() -> None:
    payload = task_payload()

    payload.update(
        {
            "status": "COMPLETED",
            "completedAt": "2026-11-26T09:00:00Z",
            "updatedAt": "2026-11-26T09:00:00Z",
        }
    )

    task = TaskSnapshot.model_validate(payload)

    assert task.status == TaskStatus.COMPLETED
    assert task.completed_at is not None


def test_due_date_before_start_date() -> None:
    payload = task_payload()

    payload.update(
        {
            "startDate": "2026-11-28",
            "dueDate": "2026-11-27",
        }
    )

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_update_before_creation() -> None:
    payload = task_payload()
    payload["updatedAt"] = "2026-11-24T09:00:00Z"

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_completion_before_creation() -> None:
    payload = task_payload()

    payload.update(
        {
            "status": "COMPLETED",
            "completedAt": "2026-11-24T09:00:00Z",
        }
    )

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_completion_after_update() -> None:
    payload = task_payload()

    payload.update(
        {
            "status": "COMPLETED",
            "completedAt": "2026-11-26T09:00:00Z",
        }
    )

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_task_cannot_be_its_own_parent() -> None:
    payload = task_payload()
    payload["parentTaskId"] = payload["id"]

    with pytest.raises(ValidationError):
        TaskSnapshot.model_validate(payload)


def test_task_model_is_immutable() -> None:
    task = TaskSnapshot.model_validate(task_payload())

    with pytest.raises(ValidationError):
        task.version = 2


def test_valid_activity_event() -> None:
    event = ActivityEvent.model_validate(activity_payload())

    assert event.event_type == "TASK_CREATED"
    assert event.actor_membership_id is None


def test_organization_level_event() -> None:
    payload = activity_payload()

    payload["taskId"] = None
    payload["projectId"] = None

    event = ActivityEvent.model_validate(payload)

    assert event.task_id is None
    assert event.project_id is None


def test_task_event_requires_project() -> None:
    payload = activity_payload()
    payload["projectId"] = None

    with pytest.raises(ValidationError):
        ActivityEvent.model_validate(payload)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("id", "invalid-uuid"),
        ("organizationId", "invalid-uuid"),
        ("eventType", ""),
        ("eventType", "x" * 101),
        ("entityType", ""),
        ("entityType", "x" * 51),
        ("entityId", "invalid-uuid"),
        ("eventKey", ""),
        ("eventKey", "   "),
        ("eventKey", "x" * 256),
        ("createdAt", "2026-11-25T09:00:00"),
        ("unexpectedField", True),
    ],
)
def test_invalid_activity_fields(
    field: str,
    value: Any,
) -> None:
    payload = activity_payload()
    payload[field] = value

    with pytest.raises(ValidationError):
        ActivityEvent.model_validate(payload)
