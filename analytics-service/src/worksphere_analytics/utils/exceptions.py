"""Safe exception types for analytics processing."""


class AnalyticsError(Exception):
    """Base exception for analytics failures."""


class DataSourceError(AnalyticsError):
    """Input source could not be opened or read."""


class DataFormatError(AnalyticsError):
    """Input source contains an unsupported structure."""


class RecordValidationError(AnalyticsError):
    """An input record failed validation."""

    def __init__(
        self,
        record_number: int,
        reason: str,
    ) -> None:
        self.record_number = record_number
        self.reason = reason

        super().__init__(f"Record {record_number}: {reason}")


class TenantScopeError(AnalyticsError):
    """A record belongs to an unexpected organization."""


class ReportGenerationError(AnalyticsError):
    """An analytics report could not be generated."""


class StorageError(AnalyticsError):
    """Temporary analytics storage operation failed."""


class DuplicateConflictError(AnalyticsError):
    """Duplicate records contain conflicting data."""


class TaskVersionConflictError(AnalyticsError):
    """Task snapshots contain conflicting version data."""
