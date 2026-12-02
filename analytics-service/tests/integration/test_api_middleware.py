"""Request body size protection tests."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.main import create_app

TEST_KEY = "d" * 64

ENDPOINT = "/api/v1/analytics/project-health"


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "ANALYTICS_SERVICE_API_KEY",
        TEST_KEY,
    )

    monkeypatch.setenv(
        "ANALYTICS_MAX_REQUEST_BYTES",
        "1024",
    )

    get_settings.cache_clear()

    try:
        with TestClient(
            create_app(),
            headers={"X-Service-Key": TEST_KEY},
        ) as test_client:
            yield test_client

    finally:
        get_settings.cache_clear()


def test_health_unaffected(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200


def test_small_request(client: TestClient) -> None:
    response = client.post(
        ENDPOINT,
        json={},
    )

    assert response.status_code == 422


def test_oversized_request(client: TestClient) -> None:
    response = client.post(
        ENDPOINT,
        content=b"x" * 2048,
        headers={
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 413

    assert response.json()["error"]["code"] == ("PAYLOAD_TOO_LARGE")


def test_exact_limit(client: TestClient) -> None:
    response = client.post(
        ENDPOINT,
        content=b" " * 1024,
        headers={
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 422


def test_streamed_oversized_request(
    client: TestClient,
) -> None:
    def chunks() -> Iterator[bytes]:
        yield b"x" * 600
        yield b"x" * 600

    response = client.post(
        ENDPOINT,
        content=chunks(),
        headers={
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 413


@pytest.mark.parametrize(
    "length",
    ["invalid", "-1"],
)
def test_invalid_content_length(
    client: TestClient,
    length: str,
) -> None:
    response = client.post(
        ENDPOINT,
        content=b"{}",
        headers={
            "Content-Length": length,
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 400


def test_underreported_content_length(
    client: TestClient,
) -> None:
    response = client.post(
        ENDPOINT,
        content=b"x" * 2048,
        headers={
            "Content-Length": "10",
            "Content-Type": "application/json",
        },
    )

    assert response.status_code == 413
