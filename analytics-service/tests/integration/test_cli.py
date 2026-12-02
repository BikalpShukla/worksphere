"""Integration tests for the analytics CLI."""

from pathlib import Path
from uuid import UUID

import pytest

from worksphere_analytics.cli import main


def arguments(
    organization_id: UUID,
    output: Path,
) -> list[str]:
    root = Path(__file__).resolve().parents[2]

    return [
        "--organization-id",
        str(organization_id),
        "--as-of",
        "2026-12-02",
        "--tasks",
        str(root / "samples/input/tasks.csv"),
        "--activities",
        str(root / "samples/input/activity.jsonl"),
        "--output",
        str(output),
    ]


@pytest.mark.integration
def test_cli_success(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    assert main(arguments(organization_id, tmp_path)) == 0

    assert (tmp_path / "summary.json").exists()
    assert (tmp_path / "overdue_tasks.csv").exists()


@pytest.mark.integration
def test_cli_cross_tenant(
    tmp_path: Path,
    other_organization_id: UUID,
) -> None:
    assert main(arguments(other_organization_id, tmp_path)) == 1

    assert not (tmp_path / "summary.json").exists()


@pytest.mark.integration
def test_cli_missing_input(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    args = arguments(organization_id, tmp_path)

    args[args.index("--tasks") + 1] = str(tmp_path / "missing.csv")

    assert main(args) == 1


@pytest.mark.integration
def test_cli_unsupported_format(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    args = arguments(organization_id, tmp_path)

    args[args.index("--tasks") + 1] = "tasks.txt"

    assert main(args) == 1


@pytest.mark.integration
def test_cli_invalid_date(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    args = arguments(organization_id, tmp_path)

    args[args.index("--as-of") + 1] = "invalid"

    with pytest.raises(SystemExit) as error:
        main(args)

    assert error.value.code == 2


@pytest.mark.integration
def test_cli_invalid_organization(
    tmp_path: Path,
    organization_id: UUID,
) -> None:
    args = arguments(organization_id, tmp_path)

    args[args.index("--organization-id") + 1] = "invalid"

    with pytest.raises(SystemExit) as error:
        main(args)

    assert error.value.code == 2
