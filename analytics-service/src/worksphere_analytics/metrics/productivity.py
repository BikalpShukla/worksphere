"""Reusable task productivity calculations."""

from worksphere_analytics.models import (
    TaskSnapshot,
    TaskStatus,
)


def calculate_completion_rate(
    completed_tasks: int,
    total_tasks: int,
    cancelled_tasks: int,
) -> float:
    """Calculate completion percentage excluding cancelled tasks."""

    if min(completed_tasks, total_tasks, cancelled_tasks) < 0:
        raise ValueError("Task counts cannot be negative.")

    eligible_tasks = total_tasks - cancelled_tasks

    if eligible_tasks < 0 or completed_tasks > eligible_tasks:
        raise ValueError("Inconsistent task counts.")

    if eligible_tasks == 0:
        return 0.0

    return round(
        completed_tasks / eligible_tasks * 100,
        2,
    )


def calculate_on_time_rate(
    on_time_tasks: int,
    completed_with_deadline: int,
) -> float | None:
    """Calculate on-time completion percentage."""

    if min(on_time_tasks, completed_with_deadline) < 0:
        raise ValueError("Task counts cannot be negative.")

    if on_time_tasks > completed_with_deadline:
        raise ValueError("Inconsistent completion counts.")

    if completed_with_deadline == 0:
        return None

    return round(
        on_time_tasks / completed_with_deadline * 100,
        2,
    )


def completion_hours(
    task: TaskSnapshot,
) -> float | None:
    """Calculate elapsed hours from creation to completion."""

    if task.status != TaskStatus.COMPLETED:
        return None

    if task.completed_at is None:
        return None

    duration = task.completed_at - task.created_at

    return duration.total_seconds() / 3600
