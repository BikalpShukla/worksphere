"""Memory-efficient JSON Lines record reader."""

import json
from collections.abc import Iterator
from pathlib import Path
from typing import TypeVar

from pydantic import BaseModel, ValidationError

from worksphere_analytics.utils.exceptions import (
    DataSourceError,
    RecordValidationError,
)

ModelT = TypeVar("ModelT", bound=BaseModel)


def read_jsonl[ModelT: BaseModel](
    path: str | Path,
    model: type[ModelT],
) -> Iterator[ModelT]:
    """Read and validate JSON Lines records individually."""

    source = Path(path)

    try:
        with source.open(
            mode="r",
            encoding="utf-8-sig",
        ) as file:
            for line_number, line in enumerate(
                file,
                start=1,
            ):
                if not line.strip():
                    continue

                try:
                    payload = json.loads(line)

                except (json.JSONDecodeError, RecursionError):
                    raise RecordValidationError(
                        line_number,
                        "Malformed JSON record.",
                    ) from None

                if not isinstance(payload, dict):
                    raise RecordValidationError(
                        line_number,
                        "JSON record must be an object.",
                    )

                try:
                    record = model.model_validate(payload)

                except ValidationError:
                    raise RecordValidationError(
                        line_number,
                        "Invalid record fields.",
                    ) from None

                yield record

    except (OSError, UnicodeError):
        raise DataSourceError("Unable to read JSON Lines input.") from None
