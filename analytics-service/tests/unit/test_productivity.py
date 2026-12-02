"""Tests for productivity metric calculations."""

import pytest

from worksphere_analytics.metrics.productivity import (
    calculate_completion_rate,
    calculate_on_time_rate,
    completion_hours,
)
from worksphere_analytics.models import TaskSnapshot


@pytest.mark.parametrize(
    ("completed", "total", "cancelled", "expected"),
    [
        (0, 0, 0, 0.0),
        (1, 3, 0, 33.33),
        (5, 10, 0, 50.0),
        (5, 10, 5, 100.0),
        (0, 5, 5, 0.0),
        (10, 10, 0, 100.0),
    ],
)
def test_completion_rate(
    completed: int,
    total: int,
    cancelled: int,
    expected: float,
) -> None:
    assert (
        calculate_completion_rate(
            completed,
            total,
            cancelled,
        )
        == expected
    )


@pytest.mark.parametrize(
    ("completed", "total", "cancelled"),
    [
        (-1, 10, 0),
        (1, -1, 0),
        (1, 10, -1),
        (10, 5, 0),
        (0, 5, 6),
    ],
)
def test_invalid_completion_counts(
    completed: int,
    total: int,
    cancelled: int,
) -> None:
    with pytest.raises(ValueError):
        calculate_completion_rate(
            completed,
            total,
            cancelled,
        )


@pytest.mark.parametrize(
    ("on_time", "total", "expected"),
    [
        (0, 0, None),
        (1, 3, 33.33),
        (5, 10, 50.0),
        (10, 10, 100.0),
        (0, 10, 0.0),
    ],
)
def test_on_time_rate(
    on_time: int,
    total: int,
    expected: float | None,
) -> None:
    assert (
        calculate_on_time_rate(
            on_time,
            total,
        )
        == expected
    )


@pytest.mark.parametrize(
    ("on_time", "total"),
    [
        (-1, 10),
        (1, -1),
        (11, 10),
    ],
)
def test_invalid_on_time_counts(
    on_time: int,
    total: int,
) -> None:
    with pytest.raises(ValueError):
        calculate_on_time_rate(
            on_time,
            total,
        )


def test_completed_task_duration(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert completion_hours(sample_tasks[0]) == 51.0


def test_incomplete_task_duration(
    sample_tasks: list[TaskSnapshot],
) -> None:
    assert completion_hours(sample_tasks[1]) is None
