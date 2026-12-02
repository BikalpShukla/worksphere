"""Integration tests for service authentication."""

import pytest
from fastapi.testclient import TestClient

from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.main import create_app

TEST_KEY = "b" * 64

ENDPOINT = "/api/v1/analytics/status"


@pytest.fixture
def client(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv(
        "ANALYTICS_SERVICE_API_KEY",
        TEST_KEY,
    )

    get_settings.cache_clear()

    try:
        with TestClient(create_app()) as test_client:
            yield test_client

    finally:
        get_settings.cache_clear()


def test_valid_service_key(client: TestClient) -> None:
    response = client.get(
        ENDPOINT,
        headers={
            "X-Service-Key": TEST_KEY,
        },
    )

    assert response.status_code == 200
    assert response.json()["status"] == "available"


def test_missing_service_key(client: TestClient) -> None:
    response = client.get(ENDPOINT)

    assert response.status_code == 401


@pytest.mark.parametrize(
    "key",
    [
        "",
        "incorrect-key",
        "a" * 64,
        "a" * 257,
    ],
)
def test_invalid_service_key(
    client: TestClient,
    key: str,
) -> None:
    response = client.get(
        ENDPOINT,
        headers={
            "X-Service-Key": key,
        },
    )

    assert response.status_code == 401

    assert response.json()["error"]["code"] == "HTTP_401"

    assert TEST_KEY not in response.text


def test_health_does_not_require_auth(
    client: TestClient,
) -> None:
    response = client.get("/health")

    assert response.status_code == 200
