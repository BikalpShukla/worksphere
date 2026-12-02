"""Validated task snapshot model for analytics processing."""

from datetime import date
from typing import Annotated, Self
from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from worksphere_analytics.models.enums import (
    TaskPriority,
    TaskStatus,
)

TaskTitle = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=200,
    ),
]


class TaskSnapshot(BaseModel):
    """Analytics projection of a WorkSphere task."""

    model_config = ConfigDict(
        extra="forbid",
        frozen=True,
        populate_by_name=True,
    )

    id: UUID

    organization_id: UUID = Field(
        alias="organizationId",
    )

    project_id: UUID = Field(
        alias="projectId",
    )

    milestone_id: UUID | None = Field(
        default=None,
        alias="milestoneId",
    )

    parent_task_id: UUID | None = Field(
        default=None,
        alias="parentTaskId",
    )

    assignee_membership_id: UUID | None = Field(
        default=None,
        alias="assigneeMembershipId",
    )

    created_by_membership_id: UUID = Field(
        alias="createdByMembershipId",
    )

    title: TaskTitle

    status: TaskStatus

    priority: TaskPriority

    start_date: date | None = Field(
        default=None,
        alias="startDate",
    )

    due_date: date | None = Field(
        default=None,
        alias="dueDate",
    )

    completed_at: AwareDatetime | None = Field(
        default=None,
        alias="completedAt",
    )

    version: int = Field(ge=1)

    created_at: AwareDatetime = Field(
        alias="createdAt",
    )

    updated_at: AwareDatetime = Field(
        alias="updatedAt",
    )

    @model_validator(mode="after")
    def validate_task_consistency(self) -> Self:
        if (
            self.start_date is not None
            and self.due_date is not None
            and self.due_date < self.start_date
        ):
            raise ValueError("Task due date cannot precede start date.")

        if self.updated_at < self.created_at:
            raise ValueError("Task update time cannot precede creation time.")

        if self.completed_at is not None and self.completed_at < self.created_at:
            raise ValueError("Task completion time cannot precede creation time.")

        if self.completed_at is not None and self.completed_at > self.updated_at:
            raise ValueError("Task completion time cannot follow update time.")

        if self.status == TaskStatus.COMPLETED and self.completed_at is None:
            raise ValueError("Completed tasks require a completion timestamp.")

        if self.parent_task_id == self.id:
            raise ValueError("A task cannot be its own parent.")

        return self
