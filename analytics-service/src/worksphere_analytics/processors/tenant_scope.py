"""Organization scope enforcement for analytics records."""

from collections.abc import Iterable, Iterator
from uuid import UUID

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.utils.exceptions import TenantScopeError


def validate_tenant(
    record: TaskSnapshot | ActivityEvent,
    organization_id: UUID,
) -> None:
    """Reject records outside the requested organization."""

    if record.organization_id != organization_id:
        raise TenantScopeError("Record belongs to an unexpected organization.")


def enforce_tenant_scope[RecordT: (TaskSnapshot, ActivityEvent)](
    records: Iterable[RecordT],
    organization_id: UUID,
) -> Iterator[RecordT]:
    """Validate organization scope without buffering records."""

    for record in records:
        validate_tenant(record, organization_id)
        yield record
