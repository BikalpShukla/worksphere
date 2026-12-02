"""Validated productivity report summary."""

from datetime import date
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ProductivitySummary(BaseModel):
    """Organization-level task and activity metrics."""

    model_config = ConfigDict(
        extra="forbid",
        frozen=True,
    )

    organization_id: UUID
    as_of_date: date

    total_tasks: int = Field(default=0, ge=0)

    todo_tasks: int = Field(default=0, ge=0)

    in_progress_tasks: int = Field(default=0, ge=0)

    in_review_tasks: int = Field(default=0, ge=0)

    blocked_tasks: int = Field(default=0, ge=0)

    completed_tasks: int = Field(default=0, ge=0)

    cancelled_tasks: int = Field(default=0, ge=0)

    overdue_tasks: int = Field(default=0, ge=0)

    unassigned_tasks: int = Field(default=0, ge=0)

    completed_with_deadline: int = Field(
        default=0,
        ge=0,
    )

    on_time_completed_tasks: int = Field(
        default=0,
        ge=0,
    )

    total_activity_events: int = Field(
        default=0,
        ge=0,
    )

    completion_rate: float = Field(
        default=0,
        ge=0,
        le=100,
    )

    on_time_completion_rate: float | None = Field(
        default=None,
        ge=0,
        le=100,
    )

    average_completion_hours: float | None = Field(
        default=None,
        ge=0,
    )
