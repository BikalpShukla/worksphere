"""Shared analytics test fixtures."""

from pathlib import Path
from uuid import UUID

import pytest

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.readers import (
    read_csv,
    read_jsonl,
)


@pytest.fixture
def organization_id() -> UUID:
    return UUID("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")


@pytest.fixture
def other_organization_id() -> UUID:
    return UUID("dddddddd-dddd-4ddd-8ddd-dddddddddddd")


@pytest.fixture
def sample_tasks() -> list[TaskSnapshot]:
    root = Path(__file__).resolve().parents[1]

    return list(
        read_csv(
            root / "samples/input/tasks.csv",
            TaskSnapshot,
        )
    )


@pytest.fixture
def sample_events() -> list[ActivityEvent]:
    root = Path(__file__).resolve().parents[1]

    return list(
        read_jsonl(
            root / "samples/input/activity.jsonl",
            ActivityEvent,
        )
    )
