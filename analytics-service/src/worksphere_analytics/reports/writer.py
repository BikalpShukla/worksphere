"""Streaming CSV and JSON report generation."""

import csv
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from worksphere_analytics.metrics.overdue import days_overdue
from worksphere_analytics.models import ProductivitySummary
from worksphere_analytics.processors import (
    AnalyticsStorage,
    iter_overdue_tasks,
)
from worksphere_analytics.utils.exceptions import ReportGenerationError


def write_reports(
    storage: AnalyticsStorage,
    summary: ProductivitySummary,
    output_directory: str | Path,
) -> None:
    """Generate analytics reports without buffering task records."""

    if storage.organization_id != summary.organization_id:
        raise ReportGenerationError("Report organization mismatch.")

    destination = Path(output_directory)

    try:
        destination.mkdir(parents=True, exist_ok=True)

        with TemporaryDirectory(
            prefix=".reports-",
            dir=destination,
        ) as directory:
            staging = Path(directory)

            _write_summary_json(
                summary,
                staging / "summary.json",
            )

            _write_summary_csv(
                summary,
                staging / "summary.csv",
            )

            _write_overdue_csv(
                storage,
                summary.as_of_date,
                staging / "overdue_tasks.csv",
            )

            _write_member_activity_csv(
                storage,
                staging / "member_activity.csv",
            )

            for report in staging.iterdir():
                report.replace(destination / report.name)

    except (OSError, csv.Error):
        raise ReportGenerationError("Unable to generate analytics reports.") from None


def _write_summary_json(
    summary: ProductivitySummary,
    path: Path,
) -> None:
    path.write_text(
        summary.model_dump_json(indent=2) + "\n",
        encoding="utf-8",
    )


def _write_summary_csv(
    summary: ProductivitySummary,
    path: Path,
) -> None:
    payload = summary.model_dump(mode="json")

    with path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:
        writer = csv.DictWriter(
            file,
            fieldnames=list(payload),
        )

        writer.writeheader()
        writer.writerow(payload)


def _safe_csv_text(value: str) -> str:
    """Reduce spreadsheet formula injection risk."""

    if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(
        ("\t", "\r", "\n")
    ):
        return "'" + value

    return value


def _write_overdue_csv(
    storage: AnalyticsStorage,
    as_of_date: date,
    path: Path,
) -> None:
    with path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:
        writer = csv.writer(file)

        writer.writerow(
            [
                "task_id",
                "organization_id",
                "project_id",
                "title",
                "status",
                "priority",
                "assignee_membership_id",
                "due_date",
                "days_overdue",
            ]
        )

        for task in iter_overdue_tasks(
            storage,
            as_of_date,
        ):
            writer.writerow(
                [
                    task.id,
                    task.organization_id,
                    task.project_id,
                    _safe_csv_text(task.title),
                    task.status.value,
                    task.priority.value,
                    task.assignee_membership_id,
                    task.due_date,
                    days_overdue(task, as_of_date),
                ]
            )


def _write_member_activity_csv(
    storage: AnalyticsStorage,
    path: Path,
) -> None:
    with path.open(
        "w",
        encoding="utf-8",
        newline="",
    ) as file:
        writer = csv.writer(file)

        writer.writerow(
            [
                "organization_id",
                "membership_id",
                "activity_count",
            ]
        )

        for membership_id, count in storage.iter_member_activity():
            writer.writerow(
                [
                    storage.organization_id,
                    membership_id,
                    count,
                ]
            )
