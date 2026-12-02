"""Validated activity event projection for analytics."""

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

EventType = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=100,
    ),
]

EntityType = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=50,
    ),
]

EventKey = Annotated[
    str,
    StringConstraints(
        min_length=1,
        max_length=255,
    ),
]


class ActivityEvent(BaseModel):
    """Analytics projection of a WorkSphere activity event."""

    model_config = ConfigDict(
        extra="forbid",
        frozen=True,
        populate_by_name=True,
    )

    id: UUID

    organization_id: UUID = Field(
        alias="organizationId",
    )

    project_id: UUID | None = Field(
        default=None,
        alias="projectId",
    )

    task_id: UUID | None = Field(
        default=None,
        alias="taskId",
    )

    actor_membership_id: UUID | None = Field(
        default=None,
        alias="actorMembershipId",
    )

    event_type: EventType = Field(
        alias="eventType",
    )

    entity_type: EntityType = Field(
        alias="entityType",
    )

    entity_id: UUID = Field(
        alias="entityId",
    )

    event_key: EventKey = Field(
        alias="eventKey",
    )

    created_at: AwareDatetime = Field(
        alias="createdAt",
    )

    @model_validator(mode="after")
    def validate_event_consistency(self) -> Self:
        if self.task_id is not None and self.project_id is None:
            raise ValueError("Task activity requires a project identifier.")

        if not self.event_key.strip():
            raise ValueError("Event key cannot contain only whitespace.")

        return self
