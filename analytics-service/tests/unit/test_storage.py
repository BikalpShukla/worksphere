"""Tests for temporary analytics storage."""

from uuid import UUID, uuid4

import pytest

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors.storage import (
    open_storage,
)
from worksphere_analytics.utils.exceptions import (
    DuplicateConflictError,
    TaskVersionConflictError,
    TenantScopeError,
)


def test_empty_storage(
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        assert storage.count_tasks() == 0
        assert storage.count_activity() == 0


def test_insert_task(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        assert storage.add_task(sample_tasks[0])
        assert storage.count_tasks() == 1

        assert list(storage.iter_tasks()) == [sample_tasks[0]]


def test_duplicate_task(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        assert storage.add_task(sample_tasks[0])
        assert not storage.add_task(sample_tasks[0])

        assert storage.count_tasks() == 1


def test_newer_task_version(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    original = sample_tasks[0]

    updated = original.model_copy(
        update={
            "version": original.version + 1,
            "title": "Updated task",
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_task(original)

        assert storage.add_task(updated)

        assert storage.count_tasks() == 1

        assert next(storage.iter_tasks()) == updated


def test_ignore_older_task_version(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    newer = sample_tasks[0]

    older = newer.model_copy(
        update={
            "version": 1,
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_task(newer)

        assert not storage.add_task(older)

        assert next(storage.iter_tasks()) == newer


def test_conflicting_task_version(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    original = sample_tasks[0]

    conflicting = original.model_copy(
        update={
            "title": "Conflicting title",
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_task(original)

        with pytest.raises(TaskVersionConflictError):
            storage.add_task(conflicting)


def test_changed_task_project(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    original = sample_tasks[0]

    updated = original.model_copy(
        update={
            "version": original.version + 1,
            "project_id": uuid4(),
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_task(original)

        with pytest.raises(TaskVersionConflictError):
            storage.add_task(updated)


def test_cross_tenant_task(
    sample_tasks: list[TaskSnapshot],
    other_organization_id: UUID,
) -> None:
    with (
        open_storage(other_organization_id) as storage,
        pytest.raises(TenantScopeError),
    ):
        storage.add_task(sample_tasks[0])


def test_insert_activity(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        assert storage.add_activity(sample_events[0])

        assert storage.count_activity() == 1

        assert next(storage.iter_activity()) == sample_events[0]


def test_duplicate_activity(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        assert storage.add_activity(sample_events[0])

        assert not storage.add_activity(sample_events[0])

        assert storage.count_activity() == 1


def test_conflicting_activity_key(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    original = sample_events[0]

    conflicting = original.model_copy(
        update={
            "id": uuid4(),
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_activity(original)

        with pytest.raises(DuplicateConflictError):
            storage.add_activity(conflicting)


def test_conflicting_activity_id(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    original = sample_events[0]

    conflicting = original.model_copy(
        update={
            "event_key": "different-key",
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_activity(original)

        with pytest.raises(DuplicateConflictError):
            storage.add_activity(conflicting)


def test_cross_tenant_activity(
    sample_events: list[ActivityEvent],
    other_organization_id: UUID,
) -> None:
    with (
        open_storage(other_organization_id) as storage,
        pytest.raises(TenantScopeError),
    ):
        storage.add_activity(sample_events[0])


def test_member_activity_counts(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        for event in sample_events:
            storage.add_activity(event)

        counts = list(storage.iter_member_activity())

        assert counts == [
            (
                sample_events[0].actor_membership_id,
                2,
            )
        ]


def test_activity_without_actor(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    event = sample_events[0].model_copy(
        update={
            "actor_membership_id": None,
        }
    )

    with open_storage(organization_id) as storage:
        storage.add_activity(event)

        assert storage.count_activity() == 1

        assert list(storage.iter_member_activity()) == []
