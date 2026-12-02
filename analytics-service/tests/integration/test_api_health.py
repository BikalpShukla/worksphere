"""Integration tests for service health endpoints."""

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.main import create_app
from worksphere_analytics.utils.exceptions import StorageError


@pytest.fixture
def client(
    monkeypatch: pytest.MonkeyPatch,
):
    monkeypatch.setenv(
        "ANALYTICS_SERVICE_API_KEY",
        "a" * 64,
    )

    get_settings.cache_clear()

    try:
        with TestClient(create_app()) as test_client:
            yield test_client

    finally:
        get_settings.cache_clear()


def test_health(client: TestClient) -> None:
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_readiness(client: TestClient) -> None:
    response = client.get("/ready")

    assert response.status_code == 200
    assert response.json()["status"] == "ready"


def test_readiness_failure(client: TestClient) -> None:
    with patch(
        "worksphere_analytics.api.routes.health.open_storage",
        side_effect=StorageError("Sensitive internal error"),
    ):
        response = client.get("/ready")

    assert response.status_code == 503
    assert "Sensitive internal error" not in response.text


def test_openapi(client: TestClient) -> None:
    response = client.get("/openapi.json")

    assert response.status_code == 200

    assert "/health" in response.json()["paths"]


def test_unknown_route(client: TestClient) -> None:
    response = client.get("/unknown")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "HTTP_404"
