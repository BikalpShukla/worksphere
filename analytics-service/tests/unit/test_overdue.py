"""Tests for task deadline calculations."""

from datetime import date

import pytest

from worksphere_analytics.metrics.overdue import (
    days_overdue,
    is_completed_on_time,
    is_overdue,
)
from worksphere_analytics.models import (
    TaskSnapshot,
    TaskStatus,
)


@pytest.mark.parametrize(
    "status",
    [
        TaskStatus.TODO,
        TaskStatus.IN_PROGRESS,
        TaskStatus.IN_REVIEW,
        TaskStatus.BLOCKED,
    ],
)
def test_active_task_is_overdue(
    sample_tasks: list[TaskSnapshot],
    status: TaskStatus,
) -> None:
    task = sample_tasks[1].model_copy(
        update={
            "status": status,
        }
    )

    assert is_overdue(
        task,
        date(2026, 12, 2),
    )


def test_completed_task_not_overdue(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert not is_overdue(
        sample_tasks[0],
        date(2026, 12, 2),
    )


def test_cancelled_task_not_overdue(
    sample_tasks: list[TaskSnapshot],
) -> None:
    task = sample_tasks[1].model_copy(
        update={
            "status": TaskStatus.CANCELLED,
        }
    )

    assert not is_overdue(
        task,
        date(2026, 12, 2),
    )


def test_due_today_not_overdue(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert not is_overdue(
        sample_tasks[1],
        date(2026, 11, 30),
    )


def test_future_deadline(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert not is_overdue(
        sample_tasks[2],
        date(2026, 12, 2),
    )


def test_no_deadline(
    sample_tasks: list[TaskSnapshot],
) -> None:
    task = sample_tasks[1].model_copy(
        update={
            "due_date": None,
        }
    )

    assert not is_overdue(
        task,
        date(2026, 12, 2),
    )


def test_days_overdue(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert (
        days_overdue(
            sample_tasks[1],
            date(2026, 12, 2),
        )
        == 2
    )


def test_non_overdue_days(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert (
        days_overdue(
            sample_tasks[2],
            date(2026, 12, 2),
        )
        == 0
    )


def test_completed_on_time(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert is_completed_on_time(sample_tasks[0]) is True


def test_completed_late(
    sample_tasks: list[TaskSnapshot],
) -> None:
    task = sample_tasks[0].model_copy(
        update={
            "due_date": date(2026, 11, 26),
        }
    )

    assert is_completed_on_time(task) is False


def test_incomplete_on_time_status(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert is_completed_on_time(sample_tasks[1]) is None


def test_completed_without_deadline(
    sample_tasks: list[TaskSnapshot],
) -> None:
    task = sample_tasks[0].model_copy(
        update={
            "due_date": None,
        }
    )

    assert is_completed_on_time(task) is None
