"""Benchmark streaming analytics processing."""

import argparse
import json
import tracemalloc
from collections.abc import Iterator
from datetime import UTC, date, datetime
from time import perf_counter
from uuid import UUID

from worksphere_analytics.models import (
    ActivityEvent,
    TaskPriority,
    TaskSnapshot,
    TaskStatus,
)
from worksphere_analytics.processors import process_exports

ORGANIZATION_ID = UUID(int=1)
PROJECT_ID = UUID(int=2)
MEMBERSHIP_ID = UUID(int=3)

CREATED_AT = datetime(2026, 11, 25, 9, tzinfo=UTC)

COMPLETED_AT = datetime(2026, 11, 27, 12, tzinfo=UTC)


def generate_tasks(
    count: int,
) -> Iterator[TaskSnapshot]:
    for index in range(count):
        completed = index % 2 == 0

        yield TaskSnapshot(
            id=UUID(int=index + 100),
            organization_id=ORGANIZATION_ID,
            project_id=PROJECT_ID,
            created_by_membership_id=MEMBERSHIP_ID,
            assignee_membership_id=MEMBERSHIP_ID,
            title=f"Benchmark task {index}",
            status=(TaskStatus.COMPLETED if completed else TaskStatus.IN_PROGRESS),
            priority=TaskPriority.MEDIUM,
            due_date=date(2026, 11, 30),
            completed_at=(COMPLETED_AT if completed else None),
            version=1,
            created_at=CREATED_AT,
            updated_at=(COMPLETED_AT if completed else CREATED_AT),
        )


def generate_events(
    count: int,
) -> Iterator[ActivityEvent]:
    for index in range(count):
        task_id = UUID(int=index + 100)

        yield ActivityEvent(
            id=UUID(int=index + count + 100),
            organization_id=ORGANIZATION_ID,
            project_id=PROJECT_ID,
            task_id=task_id,
            actor_membership_id=MEMBERSHIP_ID,
            event_type="TASK_CREATED",
            entity_type="TASK",
            entity_id=task_id,
            event_key=f"benchmark-{index}",
            created_at=CREATED_AT,
        )


def main() -> None:
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--records",
        type=int,
        default=10000,
    )

    args = parser.parse_args()

    count = args.records

    if count < 1:
        parser.error("Record count must be positive.")

    tracemalloc.start()

    started = perf_counter()

    try:
        summary = process_exports(
            ORGANIZATION_ID,
            date(2026, 12, 2),
            generate_tasks(count),
            generate_events(count),
        )

        elapsed = perf_counter() - started

        _, peak_memory = tracemalloc.get_traced_memory()

    finally:
        tracemalloc.stop()

    expected_completed = (count + 1) // 2

    assert summary.total_tasks == count
    assert summary.total_activity_events == count
    assert summary.completed_tasks == expected_completed

    assert summary.overdue_tasks == (count - expected_completed)

    result = {
        "task_records": count,
        "activity_records": count,
        "total_records": count * 2,
        "elapsed_seconds": round(elapsed, 3),
        "records_per_second": round(
            count * 2 / elapsed,
            2,
        ),
        "peak_python_memory_mb": round(
            peak_memory / (1024 * 1024),
            3,
        ),
        "correctness": "passed",
    }

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
