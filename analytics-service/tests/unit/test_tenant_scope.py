"""Tests for organization scope validation."""

from uuid import UUID

import pytest

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors.tenant_scope import (
    enforce_tenant_scope,
    validate_tenant,
)
from worksphere_analytics.utils.exceptions import (
    TenantScopeError,
)


def test_valid_task_tenant(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
) -> None:
    validate_tenant(
        sample_tasks[0],
        organization_id,
    )


def test_invalid_task_tenant(
    sample_tasks: list[TaskSnapshot],
    other_organization_id: UUID,
) -> None:
    with pytest.raises(TenantScopeError):
        validate_tenant(
            sample_tasks[0],
            other_organization_id,
        )


def test_valid_event_tenant(
    sample_events: list[ActivityEvent],
    organization_id: UUID,
) -> None:
    validate_tenant(
        sample_events[0],
        organization_id,
    )


def test_invalid_event_tenant(
    sample_events: list[ActivityEvent],
    other_organization_id: UUID,
) -> None:
    with pytest.raises(TenantScopeError):
        validate_tenant(
            sample_events[0],
            other_organization_id,
        )


def test_streaming_tenant_validation(
    sample_tasks: list[TaskSnapshot],
    organization_id: UUID,
    other_organization_id: UUID,
) -> None:
    invalid_task = sample_tasks[1].model_copy(
        update={
            "organization_id": other_organization_id,
        }
    )

    records = enforce_tenant_scope(
        [sample_tasks[0], invalid_task],
        organization_id,
    )

    assert next(records) == sample_tasks[0]

    with pytest.raises(TenantScopeError):
        next(records)


def test_empty_tenant_stream(
    organization_id: UUID,
) -> None:
    records: list[TaskSnapshot] = []

    assert (
        list(
            enforce_tenant_scope(
                records,
                organization_id,
            )
        )
        == []
    )
