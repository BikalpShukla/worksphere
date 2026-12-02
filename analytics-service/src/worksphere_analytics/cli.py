"""Command-line interface for WorkSphere analytics."""

import argparse
import sys
from collections.abc import Iterator, Sequence
from datetime import date
from pathlib import Path
from uuid import UUID

from pydantic import BaseModel

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.processors import (
    build_summary,
    ingest_records,
    open_storage,
)
from worksphere_analytics.readers import (
    read_csv,
    read_jsonl,
)
from worksphere_analytics.reports import write_reports
from worksphere_analytics.utils.exceptions import (
    AnalyticsError,
    DataFormatError,
)


def read_export[ModelT: BaseModel](
    path: Path,
    model: type[ModelT],
) -> Iterator[ModelT]:
    """Select a streaming reader by file extension."""

    suffix = path.suffix.lower()

    if suffix == ".csv":
        return read_csv(path, model)

    if suffix in {".jsonl", ".ndjson"}:
        return read_jsonl(path, model)

    raise DataFormatError("Unsupported input format. Use CSV or JSONL.")


def parse_organization(value: str) -> UUID:
    try:
        return UUID(value)
    except ValueError:
        raise argparse.ArgumentTypeError("Organization must be a valid UUID.") from None


def parse_date(value: str) -> date:
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise argparse.ArgumentTypeError("Date must use YYYY-MM-DD format.") from None


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="worksphere-analytics",
        description="Process WorkSphere analytics exports.",
    )

    parser.add_argument(
        "--organization-id",
        required=True,
        type=parse_organization,
    )

    parser.add_argument(
        "--as-of",
        required=True,
        type=parse_date,
    )

    parser.add_argument(
        "--tasks",
        required=True,
        type=Path,
    )

    parser.add_argument(
        "--activities",
        required=True,
        type=Path,
    )

    parser.add_argument(
        "--output",
        required=True,
        type=Path,
    )

    return parser


def main(
    argv: Sequence[str] | None = None,
) -> int:
    args = build_parser().parse_args(argv)

    try:
        with open_storage(args.organization_id) as storage:
            ingest_records(
                storage,
                read_export(args.tasks, TaskSnapshot),
                read_export(args.activities, ActivityEvent),
            )

            summary = build_summary(
                storage,
                args.as_of,
            )

            write_reports(
                storage,
                summary,
                args.output,
            )

        print(summary.model_dump_json(indent=2))

        return 0

    except AnalyticsError as error:
        print(
            f"Analytics error: {error}",
            file=sys.stderr,
        )

        return 1

    except KeyboardInterrupt:
        print(
            "Analytics processing interrupted.",
            file=sys.stderr,
        )

        return 130
