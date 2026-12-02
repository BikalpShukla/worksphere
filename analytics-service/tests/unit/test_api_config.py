"""Analytics configuration validation tests."""

import pytest
from pydantic import ValidationError

from worksphere_analytics.api.config import Settings


def test_valid_service_key() -> None:
    settings = Settings(
        service_api_key="a" * 64,
        _env_file=None,
    )

    assert len(settings.service_api_key.get_secret_value()) == 64


@pytest.mark.parametrize(
    "key",
    [
        "",
        "short",
        "!" * 64,
        "é" * 64,
    ],
)
def test_invalid_service_key(key: str) -> None:
    with pytest.raises(ValidationError):
        Settings(
            service_api_key=key,
            _env_file=None,
        )


@pytest.mark.parametrize(
    "limit",
    [0, 1023, 134217729],
)
def test_invalid_request_limit(limit: int) -> None:
    with pytest.raises(ValidationError):
        Settings(
            service_api_key="a" * 64,
            max_request_bytes=limit,
            _env_file=None,
        )


def test_valid_request_limit() -> None:
    settings = Settings(
        service_api_key="a" * 64,
        max_request_bytes=2048,
        _env_file=None,
    )

    assert settings.max_request_bytes == 2048


def test_secret_is_masked() -> None:
    secret = "a" * 64

    settings = Settings(
        service_api_key=secret,
        _env_file=None,
    )

    assert secret not in repr(settings)
