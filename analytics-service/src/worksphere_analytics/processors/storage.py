"""Disk-backed storage for streaming analytics processing."""

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import UUID

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors.tenant_scope import (
    validate_tenant,
)
from worksphere_analytics.utils.exceptions import (
    DuplicateConflictError,
    StorageError,
    TaskVersionConflictError,
)


class AnalyticsStorage:
    """Temporary SQLite storage scoped to one organization."""

    def __init__(
        self,
        connection: sqlite3.Connection,
        organization_id: UUID,
    ) -> None:
        self._connection = connection
        self.organization_id = organization_id

        self._initialize()

    def _initialize(self) -> None:
        self._connection.executescript(
            """
            PRAGMA cache_size = -2048;
            PRAGMA temp_store = FILE;

            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                version INTEGER NOT NULL,
                payload TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS activity_events (
                id TEXT PRIMARY KEY,
                event_key TEXT NOT NULL UNIQUE,
                actor_id TEXT,
                payload TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_activity_actor
            ON activity_events(actor_id);
            """
        )

    def add_task(self, task: TaskSnapshot) -> bool:
        """Insert a task or replace it with a newer version."""

        validate_tenant(task, self.organization_id)

        task_id = str(task.id)
        payload = task.model_dump_json()

        existing = self._connection.execute(
            """
            SELECT version, payload
            FROM tasks
            WHERE id = ?
            """,
            (task_id,),
        ).fetchone()

        if existing is None:
            self._connection.execute(
                """
                INSERT INTO tasks (id, version, payload)
                VALUES (?, ?, ?)
                """,
                (task_id, task.version, payload),
            )

            return True

        existing_version, existing_payload = existing

        if task.version < existing_version:
            return False

        previous = TaskSnapshot.model_validate_json(existing_payload)

        if task.version == existing_version:
            if task != previous:
                raise TaskVersionConflictError(
                    "Conflicting snapshots for the same task version."
                )

            return False

        if (
            task.project_id != previous.project_id
            or task.created_at != previous.created_at
            or task.created_by_membership_id != previous.created_by_membership_id
        ):
            raise TaskVersionConflictError(
                "Task identity fields cannot change between versions."
            )

        if task.updated_at < previous.updated_at:
            raise TaskVersionConflictError(
                "Newer task version has an older update timestamp."
            )

        self._connection.execute(
            """
            UPDATE tasks
            SET version = ?, payload = ?
            WHERE id = ?
            """,
            (task.version, payload, task_id),
        )

        return True

    def add_activity(self, event: ActivityEvent) -> bool:
        """Insert an event while preventing duplicate counting."""

        validate_tenant(event, self.organization_id)

        existing = self._connection.execute(
            """
            SELECT payload
            FROM activity_events
            WHERE id = ? OR event_key = ?
            """,
            (str(event.id), event.event_key),
        )

        found = False

        for row in existing:
            found = True

            previous = ActivityEvent.model_validate_json(row[0])

            if previous != event:
                raise DuplicateConflictError("Conflicting duplicate activity event.")

        if found:
            return False

        actor_id = (
            str(event.actor_membership_id)
            if event.actor_membership_id is not None
            else None
        )

        self._connection.execute(
            """
            INSERT INTO activity_events (
                id,
                event_key,
                actor_id,
                payload
            )
            VALUES (?, ?, ?, ?)
            """,
            (
                str(event.id),
                event.event_key,
                actor_id,
                event.model_dump_json(),
            ),
        )

        return True

    def iter_tasks(self) -> Iterator[TaskSnapshot]:
        """Yield unique task snapshots incrementally."""

        cursor = self._connection.execute(
            """
            SELECT payload
            FROM tasks
            ORDER BY id
            """
        )

        for row in cursor:
            yield TaskSnapshot.model_validate_json(row[0])

    def iter_activity(self) -> Iterator[ActivityEvent]:
        """Yield unique activity events incrementally."""

        cursor = self._connection.execute(
            """
            SELECT payload
            FROM activity_events
            ORDER BY id
            """
        )

        for row in cursor:
            yield ActivityEvent.model_validate_json(row[0])

    def count_tasks(self) -> int:
        """Return the number of unique tasks."""

        row = self._connection.execute("SELECT COUNT(*) FROM tasks").fetchone()

        return int(row[0])

    def count_activity(self) -> int:
        """Return the number of unique activity events."""

        row = self._connection.execute(
            "SELECT COUNT(*) FROM activity_events"
        ).fetchone()

        return int(row[0])

    def iter_member_activity(
        self,
    ) -> Iterator[tuple[UUID, int]]:
        """Yield activity counts grouped by membership."""

        cursor = self._connection.execute(
            """
            SELECT actor_id, COUNT(*)
            FROM activity_events
            WHERE actor_id IS NOT NULL
            GROUP BY actor_id
            ORDER BY actor_id
            """
        )

        for actor_id, count in cursor:
            yield UUID(actor_id), int(count)

    def commit(self) -> None:
        """Commit the current processing transaction."""

        self._connection.commit()


@contextmanager
def open_storage(
    organization_id: UUID,
) -> Iterator[AnalyticsStorage]:
    """Create and automatically clean up temporary storage."""

    try:
        with TemporaryDirectory(prefix="worksphere-analytics-") as directory:
            database_path = Path(directory) / "analytics.sqlite3"

            connection = sqlite3.connect(database_path)

            try:
                storage = AnalyticsStorage(
                    connection,
                    organization_id,
                )

                yield storage

            finally:
                connection.close()

    except (sqlite3.Error, OSError):
        raise StorageError("Temporary analytics storage operation failed.") from None
