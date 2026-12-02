"""Request and response schemas for analytics endpoints."""

from datetime import date
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field

from worksphere_analytics.models import (
    ActivityEvent,
    ProductivitySummary,
    TaskSnapshot,
)


class AnalyticsRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    organization_id: UUID
    project_id: UUID
    as_of_date: date

    tasks: list[TaskSnapshot] = Field(
        max_length=100000,
    )

    activities: list[ActivityEvent] = Field(
        default_factory=list,
        max_length=200000,
    )


class ProjectHealthResponse(BaseModel):
    project_id: UUID
    risk_level: Literal[
        "NO_DATA",
        "LOW",
        "MEDIUM",
        "HIGH",
    ]
    overdue_rate: float
    blocked_rate: float
    summary: ProductivitySummary


class MemberWorkload(BaseModel):
    membership_id: UUID
    total_tasks: int = 0
    active_tasks: int = 0
    completed_tasks: int = 0
    overdue_tasks: int = 0
    blocked_tasks: int = 0
    activity_count: int = 0


class WorkloadResponse(BaseModel):
    organization_id: UUID
    project_id: UUID
    total_members: int
    unassigned_active_tasks: int
    members: list[MemberWorkload]


class CycleTimeResponse(BaseModel):
    organization_id: UUID
    project_id: UUID
    completed_tasks: int
    measured_tasks: int
    average_hours: float | None
    minimum_hours: float | None
    maximum_hours: float | None


class DeliveryResponse(BaseModel):
    organization_id: UUID
    project_id: UUID
    completed_tasks: int
    completed_with_deadline: int
    on_time_completed_tasks: int
    late_completed_tasks: int
    overdue_tasks: int
    on_time_delivery_rate: float | None
