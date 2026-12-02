"""Tests for analytics report generation."""

import csv
import json
from datetime import date
from pathlib import Path
from uuid import UUID, uuid4

import pytest

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors import (
    build_summary,
    ingest_records,
    open_storage,
)
from worksphere_analytics.reports import write_reports
from worksphere_analytics.reports.writer import _safe_csv_text
from worksphere_analytics.utils.exceptions import ReportGenerationError


def test_generate_reports(
    tmp_path: Path,
    organization_id: UUID,
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
) -> None:
    with open_storage(organization_id) as storage:
        ingest_records(
            storage,
            sample_tasks,
            sample_events,
        )

        summary = build_summary(
            storage,
            date(2026, 12, 2),
        )

        write_reports(storage, summary, tmp_path)

    assert {p.name for p in tmp_path.iterdir()} == {
        "summary.json",
        "summary.csv",
        "overdue_tasks.csv",
        "member_activity.csv",
    }

    payload = json.loads((tmp_path / "summary.json").read_text(encoding="utf-8"))

    assert payload["total_tasks"] == 3
    assert payload["completion_rate"] == 33.33

    with (tmp_path / "summary.csv").open(
        encoding="utf-8",
        newline="",
    ) as file:
        rows = list(csv.DictReader(file))

    assert len(rows) == 1
    assert rows[0]["total_tasks"] == "3"

    with (tmp_path / "overdue_tasks.csv").open(
        encoding="utf-8",
        newline="",
    ) as file:
        rows = list(csv.DictReader(file))

    assert len(rows) == 1
    assert rows[0]["days_overdue"] == "2"

    with (tmp_path / "member_activity.csv").open(
        encoding="utf-8",
        newline="",
    ) as file:
        rows = list(csv.DictReader(file))

    assert len(rows) == 1
    assert rows[0]["activity_count"] == "2"


def test_empty_reports(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        summary = build_summary(
            storage,
            date(2026, 12, 2),
        )

        write_reports(storage, summary, tmp_path)

    with (tmp_path / "overdue_tasks.csv").open(
        encoding="utf-8",
        newline="",
    ) as file:
        assert list(csv.DictReader(file)) == []


def test_report_organization_mismatch(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    with open_storage(organization_id) as storage:
        summary = build_summary(
            storage,
            date(2026, 12, 2),
        )

        invalid = summary.model_copy(update={"organization_id": uuid4()})

        with pytest.raises(ReportGenerationError):
            write_reports(storage, invalid, tmp_path)


def test_invalid_output_directory(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    destination = tmp_path / "not-a-directory"

    destination.write_text(
        "test",
        encoding="utf-8",
    )

    with open_storage(organization_id) as storage:
        summary = build_summary(
            storage,
            date(2026, 12, 2),
        )

        with pytest.raises(ReportGenerationError):
            write_reports(
                storage,
                summary,
                destination,
            )


@pytest.mark.parametrize(
    "value",
    [
        "=1+1",
        "+1",
        "-1",
        "@SUM(A1)",
        "\tformula",
        "\rformula",
        "\nformula",
        "  =1+1",
    ],
)
def test_formula_injection_protection(
    value: str,
) -> None:
    assert _safe_csv_text(value) == "'" + value


def test_normal_csv_text() -> None:
    assert _safe_csv_text("Implement login") == "Implement login"
