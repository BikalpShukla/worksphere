"""Streaming analytics aggregation pipeline."""

from collections.abc import Iterable, Iterator
from datetime import date
from uuid import UUID

from worksphere_analytics.metrics.overdue import (
    is_completed_on_time,
    is_overdue,
)
from worksphere_analytics.metrics.productivity import (
    calculate_completion_rate,
    calculate_on_time_rate,
    completion_hours,
)
from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
    TaskStatus,
)
from worksphere_analytics.models.summary import (
    ProductivitySummary,
)
from worksphere_analytics.processors.storage import (
    AnalyticsStorage,
    open_storage,
)


def ingest_records(
    storage: AnalyticsStorage,
    tasks: Iterable[TaskSnapshot],
    activities: Iterable[ActivityEvent],
) -> None:
    """Ingest records incrementally into temporary storage."""

    for index, task in enumerate(tasks, start=1):
        storage.add_task(task)

        if index % 1000 == 0:
            storage.commit()

    storage.commit()

    for index, event in enumerate(activities, start=1):
        storage.add_activity(event)

        if index % 1000 == 0:
            storage.commit()

    storage.commit()


def build_summary(
    storage: AnalyticsStorage,
    as_of_date: date,
) -> ProductivitySummary:
    """Aggregate productivity metrics without buffering tasks."""

    status_counts = {status: 0 for status in TaskStatus}

    total_tasks = 0
    overdue_tasks = 0
    unassigned_tasks = 0

    completed_with_deadline = 0
    on_time_completed_tasks = 0

    completion_duration_sum = 0.0
    completion_duration_count = 0

    for task in storage.iter_tasks():
        total_tasks += 1

        status_counts[task.status] += 1

        if is_overdue(task, as_of_date):
            overdue_tasks += 1

        if task.assignee_membership_id is None:
            unassigned_tasks += 1

        on_time = is_completed_on_time(task)

        if on_time is not None:
            completed_with_deadline += 1

            if on_time:
                on_time_completed_tasks += 1

        duration = completion_hours(task)

        if duration is not None:
            completion_duration_sum += duration
            completion_duration_count += 1

    completed_tasks = status_counts[TaskStatus.COMPLETED]

    cancelled_tasks = status_counts[TaskStatus.CANCELLED]

    average_hours = (
        round(
            completion_duration_sum / completion_duration_count,
            2,
        )
        if completion_duration_count
        else None
    )

    return ProductivitySummary(
        organization_id=storage.organization_id,
        as_of_date=as_of_date,
        total_tasks=total_tasks,
        todo_tasks=status_counts[TaskStatus.TODO],
        in_progress_tasks=status_counts[TaskStatus.IN_PROGRESS],
        in_review_tasks=status_counts[TaskStatus.IN_REVIEW],
        blocked_tasks=status_counts[TaskStatus.BLOCKED],
        completed_tasks=completed_tasks,
        cancelled_tasks=cancelled_tasks,
        overdue_tasks=overdue_tasks,
        unassigned_tasks=unassigned_tasks,
        completed_with_deadline=completed_with_deadline,
        on_time_completed_tasks=on_time_completed_tasks,
        total_activity_events=storage.count_activity(),
        completion_rate=calculate_completion_rate(
            completed_tasks,
            total_tasks,
            cancelled_tasks,
        ),
        on_time_completion_rate=calculate_on_time_rate(
            on_time_completed_tasks,
            completed_with_deadline,
        ),
        average_completion_hours=average_hours,
    )


def iter_overdue_tasks(
    storage: AnalyticsStorage,
    as_of_date: date,
) -> Iterator[TaskSnapshot]:
    """Yield overdue tasks without collecting them in memory."""

    for task in storage.iter_tasks():
        if is_overdue(task, as_of_date):
            yield task


def process_exports(
    organization_id: UUID,
    as_of_date: date,
    tasks: Iterable[TaskSnapshot],
    activities: Iterable[ActivityEvent],
) -> ProductivitySummary:
    """Process task and activity exports into a summary."""

    with open_storage(organization_id) as storage:
        ingest_records(
            storage,
            tasks,
            activities,
        )

        return build_summary(
            storage,
            as_of_date,
        )
