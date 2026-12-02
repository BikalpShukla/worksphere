"""Tests for streaming CSV and JSON Lines readers."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from pydantic import BaseModel

from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.readers import (
    read_csv,
    read_jsonl,
)
from worksphere_analytics.utils.exceptions import (
    DataFormatError,
    DataSourceError,
    RecordValidationError,
)


class SampleRecord(BaseModel):
    name: str
    count: int


def write_input(
    directory: Path,
    filename: str,
    content: str,
) -> Path:
    path = directory / filename
    path.write_text(content, encoding="utf-8")

    return path


def test_read_valid_csv(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha,1\nBeta,2\n",
    )

    records = list(read_csv(path, SampleRecord))

    assert len(records) == 2
    assert records[0].name == "Alpha"
    assert records[1].count == 2


def test_csv_reader_is_lazy(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha,1\nBeta,invalid\n",
    )

    records = read_csv(path, SampleRecord)

    assert isinstance(records, Iterator)
    assert next(records).name == "Alpha"

    with pytest.raises(RecordValidationError):
        next(records)


def test_empty_csv(tmp_path: Path) -> None:
    path = write_input(tmp_path, "input.csv", "")

    with pytest.raises(DataFormatError):
        list(read_csv(path, SampleRecord))


def test_header_only_csv(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\n",
    )

    assert list(read_csv(path, SampleRecord)) == []


def test_duplicate_csv_headers(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,name\nAlpha,Beta\n",
    )

    with pytest.raises(DataFormatError):
        list(read_csv(path, SampleRecord))


def test_empty_csv_header(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,\nAlpha,1\n",
    )

    with pytest.raises(DataFormatError):
        list(read_csv(path, SampleRecord))


def test_csv_extra_columns(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha,1,extra\n",
    )

    with pytest.raises(RecordValidationError):
        list(read_csv(path, SampleRecord))


def test_csv_missing_columns(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha\n",
    )

    with pytest.raises(RecordValidationError):
        list(read_csv(path, SampleRecord))


def test_csv_invalid_field(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha,invalid\n",
    )

    with pytest.raises(RecordValidationError) as error:
        list(read_csv(path, SampleRecord))

    assert error.value.record_number == 2


def test_csv_missing_file(tmp_path: Path) -> None:
    with pytest.raises(DataSourceError):
        list(
            read_csv(
                tmp_path / "missing.csv",
                SampleRecord,
            )
        )


def test_csv_quoted_fields(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        'name,count\n"Alpha, Beta",1\n',
    )

    records = list(read_csv(path, SampleRecord))

    assert records[0].name == "Alpha, Beta"


def test_malformed_csv(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        'name,count\n"Alpha,1\n',
    )

    with pytest.raises(DataFormatError):
        list(read_csv(path, SampleRecord))


def test_read_valid_jsonl(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '{"name":"Alpha","count":1}\n{"name":"Beta","count":2}\n',
    )

    records = list(read_jsonl(path, SampleRecord))

    assert len(records) == 2
    assert records[1].name == "Beta"


def test_jsonl_reader_is_lazy(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '{"name":"Alpha","count":1}\ninvalid\n',
    )

    records = read_jsonl(path, SampleRecord)

    assert isinstance(records, Iterator)
    assert next(records).count == 1

    with pytest.raises(RecordValidationError):
        next(records)


def test_jsonl_blank_lines(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '\n{"name":"Alpha","count":1}\n\n',
    )

    assert len(list(read_jsonl(path, SampleRecord))) == 1


def test_empty_jsonl(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        "",
    )

    assert list(read_jsonl(path, SampleRecord)) == []


def test_malformed_jsonl(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '{"name":\n',
    )

    with pytest.raises(RecordValidationError):
        list(read_jsonl(path, SampleRecord))


@pytest.mark.parametrize(
    "content",
    ["[]", "null", "42", '"text"'],
)
def test_jsonl_rejects_non_objects(
    tmp_path: Path,
    content: str,
) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        content,
    )

    with pytest.raises(RecordValidationError):
        list(read_jsonl(path, SampleRecord))


def test_jsonl_invalid_field(tmp_path: Path) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '{"name":"Alpha","count":"invalid"}\n',
    )

    with pytest.raises(RecordValidationError):
        list(read_jsonl(path, SampleRecord))


def test_jsonl_missing_file(tmp_path: Path) -> None:
    with pytest.raises(DataSourceError):
        list(
            read_jsonl(
                tmp_path / "missing.jsonl",
                SampleRecord,
            )
        )


def test_csv_error_does_not_expose_input(
    tmp_path: Path,
) -> None:
    path = write_input(
        tmp_path,
        "input.csv",
        "name,count\nAlpha,private-value\n",
    )

    with pytest.raises(RecordValidationError) as error:
        list(read_csv(path, SampleRecord))

    assert "private-value" not in str(error.value)


def test_jsonl_error_does_not_expose_input(
    tmp_path: Path,
) -> None:
    path = write_input(
        tmp_path,
        "input.jsonl",
        '{"name":"Alpha","count":"private-value"}\n',
    )

    with pytest.raises(RecordValidationError) as error:
        list(read_jsonl(path, SampleRecord))

    assert "private-value" not in str(error.value)


def test_sample_tasks_csv() -> None:
    root = Path(__file__).resolve().parents[2]

    records = list(
        read_csv(
            root / "samples/input/tasks.csv",
            TaskSnapshot,
        )
    )

    assert len(records) == 3


def test_sample_activity_jsonl() -> None:
    root = Path(__file__).resolve().parents[2]

    records = list(
        read_jsonl(
            root / "samples/input/activity.jsonl",
            ActivityEvent,
        )
    )

    assert len(records) == 2
