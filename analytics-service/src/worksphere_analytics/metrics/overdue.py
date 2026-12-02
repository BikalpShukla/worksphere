"""Deadline and overdue task calculations."""

from datetime import UTC, date

from worksphere_analytics.models import (
    TERMINAL_TASK_STATUSES,
    TaskSnapshot,
    TaskStatus,
)


def is_overdue(
    task: TaskSnapshot,
    as_of_date: date,
) -> bool:
    """Determine whether an unfinished task is overdue."""

    if task.status in TERMINAL_TASK_STATUSES:
        return False

    if task.due_date is None:
        return False

    return task.due_date < as_of_date


def days_overdue(
    task: TaskSnapshot,
    as_of_date: date,
) -> int:
    """Return the number of overdue calendar days."""

    if not is_overdue(task, as_of_date):
        return 0

    if task.due_date is None:
        return 0

    return (as_of_date - task.due_date).days


def is_completed_on_time(
    task: TaskSnapshot,
) -> bool | None:
    """Determine whether a completed task met its deadline."""

    if task.status != TaskStatus.COMPLETED:
        return None

    if task.completed_at is None or task.due_date is None:
        return None

    completion_date = task.completed_at.astimezone(UTC).date()

    return completion_date <= task.due_date
