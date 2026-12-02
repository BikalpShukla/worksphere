"""Integration tests for streaming analytics processing."""

from datetime import date
from itertools import chain
from uuid import UUID

import pytest

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors.pipeline import (
    ingest_records,
    iter_overdue_tasks,
    process_exports,
)
from worksphere_analytics.processors.storage import (
    open_storage,
)
from worksphere_analytics.utils.exceptions import (
    TenantScopeError,
)


@pytest.mark.integration
def test_complete_pipeline(
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    summary = process_exports(
        organization_id,
        date(2026, 12, 2),
        iter(sample_tasks),
        iter(sample_events),
    )

    assert summary.total_tasks == 3
    assert summary.completed_tasks == 1
    assert summary.todo_tasks == 1
    assert summary.in_progress_tasks == 1
    assert summary.overdue_tasks == 1
    assert summary.unassigned_tasks == 1

    assert summary.completion_rate == 33.33
    assert summary.total_activity_events == 2
    assert summary.average_completion_hours == 51.0

    assert summary.on_time_completion_rate == 100.0


@pytest.mark.integration
def test_pipeline_deduplication(
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    summary = process_exports(
        organization_id,
        date(2026, 12, 2),
        chain(sample_tasks, sample_tasks),
        chain(sample_events, sample_events),
    )

    assert summary.total_tasks == 3
    assert summary.total_activity_events == 2


@pytest.mark.integration
def test_empty_pipeline(
    organization_id: UUID,
) -> None:
    summary = process_exports(
        organization_id,
        date(2026, 12, 2),
        [],
        [],
    )

    assert summary.total_tasks == 0
    assert summary.completed_tasks == 0
    assert summary.overdue_tasks == 0
    assert summary.total_activity_events == 0
    assert summary.completion_rate == 0.0

    assert summary.average_completion_hours is None

    assert summary.on_time_completion_rate is None


@pytest.mark.integration
def test_pipeline_rejects_cross_tenant_data(
    sample_tasks: list[TaskSnapshot],
    other_organization_id: UUID,
) -> None:
    with pytest.raises(TenantScopeError):
        process_exports(
            other_organization_id,
            date(2026, 12, 2),
            iter(sample_tasks),
            [],
        )


@pytest.mark.integration
def test_pipeline_overdue_records(
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        ingest_records(
            storage,
            sample_tasks,
            sample_events,
        )

        overdue = list(
            iter_overdue_tasks(
                storage,
                date(2026, 12, 2),
            )
        )

        assert len(overdue) == 1

        assert overdue[0].id == sample_tasks[1].id


@pytest.mark.integration
def test_pipeline_multiple_commit_batches(
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    tasks = (sample_tasks[0] for _ in range(2001))

    events = (sample_events[0] for _ in range(2001))

    summary = process_exports(
        organization_id,
        date(2026, 12, 2),
        tasks,
        events,
    )

    assert summary.total_tasks == 1

    assert summary.total_activity_events == 1

    assert summary.completion_rate == 100.0
