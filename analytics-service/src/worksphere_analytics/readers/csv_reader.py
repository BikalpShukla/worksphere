"""Memory-efficient CSV record reader."""

import csv
from collections.abc import Iterator
from pathlib import Path
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from worksphere_analytics.utils.exceptions import (
    DataFormatError,
    DataSourceError,
    RecordValidationError,
)

ModelT = TypeVar("ModelT", bound=BaseModel)


def read_csv[ModelT: BaseModel](
    path: str | Path,
    model: type[ModelT],
) -> Iterator[ModelT]:
    """Read and validate CSV records one at a time."""

    source = Path(path)

    try:
        with source.open(
            mode="r",
            encoding="utf-8-sig",
            newline="",
        ) as file:
            reader = csv.DictReader(
                file,
                strict=True,
            )

            headers = reader.fieldnames

            if not headers:
                raise DataFormatError("CSV input requires a header row.")

            if any(not header.strip() for header in headers):
                raise DataFormatError("CSV headers cannot be empty.")

            if len(headers) != len(set(headers)):
                raise DataFormatError("CSV headers must be unique.")

            for record_number, row in enumerate(
                reader,
                start=2,
            ):
                if None in row:
                    raise RecordValidationError(
                        record_number,
                        "Unexpected extra columns.",
                    )

                normalized: dict[str, str | None] = {}

                for key, value in row.items():
                    if value is None:
                        raise RecordValidationError(
                            record_number,
                            "Missing CSV column value.",
                        )

                    normalized[key] = None if value == "" else value

                try:
                    record = model.model_validate(normalized)
                except ValidationError:
                    raise RecordValidationError(
                        record_number,
                        "Invalid record fields.",
                    ) from None

                yield record

    except (OSError, UnicodeError):
        raise DataSourceError("Unable to read CSV input.") from None

    except csv.Error:
        raise DataFormatError("Malformed CSV input.") from None
