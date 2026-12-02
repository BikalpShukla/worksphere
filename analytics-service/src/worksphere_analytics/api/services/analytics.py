"""Business logic for project analytics."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Literal
from uuid import UUID

from fastapi import HTTPException

from worksphere_analytics.api.config import Settings
from worksphere_analytics.api.schemas.analytics import (
    AnalyticsRequest,
    CycleTimeResponse,
    DeliveryResponse,
    MemberWorkload,
    ProjectHealthResponse,
    WorkloadResponse,
)
from worksphere_analytics.metrics.overdue import is_overdue
from worksphere_analytics.metrics.productivity import completion_hours
from worksphere_analytics.models import TaskStatus
from worksphere_analytics.models.enums import TERMINAL_TASK_STATUSES
from worksphere_analytics.processors import (
    AnalyticsStorage,
    build_summary,
    ingest_records,
    open_storage,
)
from worksphere_analytics.utils.exceptions import TenantScopeError


def validate_request(
    payload: AnalyticsRequest,
    settings: Settings,
) -> None:
    """Validate limits and project ownership."""

    if (
        len(payload.tasks) > settings.max_task_records
        or len(payload.activities) > settings.max_activity_records
    ):
        raise HTTPException(
            status_code=413,
            detail="Request payload is too large.",
        )

    for task in payload.tasks:
        if task.organization_id != payload.organization_id:
            raise TenantScopeError("Record organization mismatch.")

        if task.project_id != payload.project_id:
            raise HTTPException(
                status_code=403,
                detail="Access denied.",
            )

    for event in payload.activities:
        if event.organization_id != payload.organization_id:
            raise TenantScopeError("Record organization mismatch.")

        if event.project_id != payload.project_id:
            raise HTTPException(
                status_code=403,
                detail="Access denied.",
            )


@contextmanager
def prepare_storage(
    payload: AnalyticsRequest,
    settings: Settings,
) -> Iterator[AnalyticsStorage]:
    """Prepare validated and deduplicated records."""

    validate_request(payload, settings)

    with open_storage(payload.organization_id) as storage:
        ingest_records(
            storage,
            payload.tasks,
            payload.activities,
        )

        yield storage


def percentage(
    numerator: int,
    denominator: int,
) -> float:
    if denominator == 0:
        return 0.0

    return round(
        numerator / denominator * 100,
        2,
    )


def project_health(
    payload: AnalyticsRequest,
    settings: Settings,
) -> ProjectHealthResponse:
    with prepare_storage(
        payload,
        settings,
    ) as storage:
        summary = build_summary(
            storage,
            payload.as_of_date,
        )

    eligible = summary.total_tasks - summary.cancelled_tasks

    active = eligible - summary.completed_tasks

    overdue_rate = percentage(
        summary.overdue_tasks,
        active,
    )

    blocked_rate = percentage(
        summary.blocked_tasks,
        active,
    )

    risk: Literal[
        "NO_DATA",
        "LOW",
        "MEDIUM",
        "HIGH",
    ]

    if eligible == 0:
        risk = "NO_DATA"

    elif overdue_rate >= 30 or blocked_rate >= 25:
        risk = "HIGH"

    elif summary.overdue_tasks or summary.blocked_tasks:
        risk = "MEDIUM"

    else:
        risk = "LOW"

    return ProjectHealthResponse(
        project_id=payload.project_id,
        risk_level=risk,
        overdue_rate=overdue_rate,
        blocked_rate=blocked_rate,
        summary=summary,
    )


def workload(
    payload: AnalyticsRequest,
    settings: Settings,
) -> WorkloadResponse:
    members: dict[UUID, MemberWorkload] = {}

    unassigned_active_tasks = 0

    with prepare_storage(
        payload,
        settings,
    ) as storage:
        for task in storage.iter_tasks():
            if task.status == TaskStatus.CANCELLED:
                continue

            active = task.status not in TERMINAL_TASK_STATUSES

            membership_id = task.assignee_membership_id

            if membership_id is None:
                if active:
                    unassigned_active_tasks += 1

                continue

            if membership_id not in members:
                members[membership_id] = MemberWorkload(
                    membership_id=membership_id,
                )

            member = members[membership_id]

            member.total_tasks += 1

            if active:
                member.active_tasks += 1

            if task.status == TaskStatus.COMPLETED:
                member.completed_tasks += 1

            if task.status == TaskStatus.BLOCKED:
                member.blocked_tasks += 1

            if is_overdue(task, payload.as_of_date):
                member.overdue_tasks += 1

        for membership_id, count in storage.iter_member_activity():
            if membership_id not in members:
                members[membership_id] = MemberWorkload(
                    membership_id=membership_id,
                )

            members[membership_id].activity_count = count

    ordered_members = sorted(
        members.values(),
        key=lambda member: (
            -member.active_tasks,
            str(member.membership_id),
        ),
    )

    return WorkloadResponse(
        organization_id=payload.organization_id,
        project_id=payload.project_id,
        total_members=len(ordered_members),
        unassigned_active_tasks=unassigned_active_tasks,
        members=ordered_members,
    )


def cycle_time(
    payload: AnalyticsRequest,
    settings: Settings,
) -> CycleTimeResponse:
    completed_tasks = 0
    measured_tasks = 0
    total_hours = 0.0

    minimum: float | None = None
    maximum: float | None = None

    with prepare_storage(
        payload,
        settings,
    ) as storage:
        for task in storage.iter_tasks():
            if task.status != TaskStatus.COMPLETED:
                continue

            completed_tasks += 1

            hours = completion_hours(task)

            if hours is None:
                continue

            measured_tasks += 1
            total_hours += hours

            if minimum is None or hours < minimum:
                minimum = hours

            if maximum is None or hours > maximum:
                maximum = hours

    return CycleTimeResponse(
        organization_id=payload.organization_id,
        project_id=payload.project_id,
        completed_tasks=completed_tasks,
        measured_tasks=measured_tasks,
        average_hours=(
            round(total_hours / measured_tasks, 2) if measured_tasks else None
        ),
        minimum_hours=(round(minimum, 2) if minimum is not None else None),
        maximum_hours=(round(maximum, 2) if maximum is not None else None),
    )


def delivery(
    payload: AnalyticsRequest,
    settings: Settings,
) -> DeliveryResponse:
    with prepare_storage(
        payload,
        settings,
    ) as storage:
        summary = build_summary(
            storage,
            payload.as_of_date,
        )

    return DeliveryResponse(
        organization_id=payload.organization_id,
        project_id=payload.project_id,
        completed_tasks=summary.completed_tasks,
        completed_with_deadline=(summary.completed_with_deadline),
        on_time_completed_tasks=(summary.on_time_completed_tasks),
        late_completed_tasks=(
            summary.completed_with_deadline - summary.on_time_completed_tasks
        ),
        overdue_tasks=summary.overdue_tasks,
        on_time_delivery_rate=(summary.on_time_completion_rate),
    )
