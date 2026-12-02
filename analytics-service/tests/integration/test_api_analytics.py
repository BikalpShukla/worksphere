"""Integration tests for analytics business endpoints."""

from typing import Any
from unittest.mock import patch
from uuid import UUID, uuid4

import pytest
from fastapi.testclient import TestClient

from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.main import create_app
from worksphere_analytics.models import (
    ActivityEvent,
    TaskSnapshot,
)
from worksphere_analytics.utils.exceptions import StorageError

TEST_KEY = "c" * 64

PREFIX = "/api/v1/analytics"

ENDPOINTS = [
    "project-health",
    "workload",
    "cycle-time",
    "delivery",
]


@pytest.fixture
def client(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv(
        "ANALYTICS_SERVICE_API_KEY",
        TEST_KEY,
    )

    monkeypatch.setenv(
        "ANALYTICS_MAX_TASK_RECORDS",
        "10000",
    )

    monkeypatch.setenv(
        "ANALYTICS_MAX_ACTIVITY_RECORDS",
        "20000",
    )

    get_settings.cache_clear()

    try:
        with TestClient(
            create_app(),
            headers={"X-Service-Key": TEST_KEY},
            raise_server_exceptions=False,
        ) as test_client:
            yield test_client

    finally:
        get_settings.cache_clear()


@pytest.fixture
def payload(
    organization_id: UUID,
    sample_tasks: list[TaskSnapshot],
    sample_events: list[ActivityEvent],
) -> dict[str, Any]:
    return {
        "organization_id": str(organization_id),
        "project_id": str(sample_tasks[0].project_id),
        "as_of_date": "2026-12-02",
        "tasks": [task.model_dump(mode="json") for task in sample_tasks],
        "activities": [event.model_dump(mode="json") for event in sample_events],
    }


def test_project_health(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    response = client.post(
        f"{PREFIX}/project-health",
        json=payload,
    )

    assert response.status_code == 200

    result = response.json()

    assert result["risk_level"] == "HIGH"
    assert result["overdue_rate"] == 50.0
    assert result["blocked_rate"] == 0.0
    assert result["summary"]["total_tasks"] == 3
    assert result["summary"]["completion_rate"] == 33.33


def test_workload(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    response = client.post(
        f"{PREFIX}/workload",
        json=payload,
    )

    assert response.status_code == 200

    result = response.json()

    assert result["total_members"] == 1
    assert result["unassigned_active_tasks"] == 1

    member = result["members"][0]

    assert member["total_tasks"] == 2
    assert member["active_tasks"] == 1
    assert member["completed_tasks"] == 1
    assert member["overdue_tasks"] == 1
    assert member["activity_count"] == 2


def test_cycle_time(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    response = client.post(
        f"{PREFIX}/cycle-time",
        json=payload,
    )

    assert response.status_code == 200

    result = response.json()

    assert result["completed_tasks"] == 1
    assert result["measured_tasks"] == 1
    assert result["average_hours"] == 51.0
    assert result["minimum_hours"] == 51.0
    assert result["maximum_hours"] == 51.0


def test_delivery(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    response = client.post(
        f"{PREFIX}/delivery",
        json=payload,
    )

    assert response.status_code == 200

    result = response.json()

    assert result["completed_tasks"] == 1
    assert result["completed_with_deadline"] == 1
    assert result["on_time_completed_tasks"] == 1
    assert result["late_completed_tasks"] == 0
    assert result["overdue_tasks"] == 1
    assert result["on_time_delivery_rate"] == 100.0


@pytest.mark.parametrize("endpoint", ENDPOINTS)
def test_invalid_credentials(
    client: TestClient,
    payload: dict[str, Any],
    endpoint: str,
) -> None:
    response = client.post(
        f"{PREFIX}/{endpoint}",
        json=payload,
        headers={"X-Service-Key": "invalid"},
    )

    assert response.status_code == 401


@pytest.mark.parametrize("endpoint", ENDPOINTS)
def test_invalid_payload(
    client: TestClient,
    endpoint: str,
) -> None:
    response = client.post(
        f"{PREFIX}/{endpoint}",
        json={},
    )

    assert response.status_code == 422
    assert response.json()["error"]["code"] == ("VALIDATION_ERROR")


@pytest.mark.parametrize("endpoint", ENDPOINTS)
def test_cross_tenant_task(
    client: TestClient,
    payload: dict[str, Any],
    endpoint: str,
) -> None:
    payload["tasks"][0]["organization_id"] = str(uuid4())

    response = client.post(
        f"{PREFIX}/{endpoint}",
        json=payload,
    )

    assert response.status_code == 403


@pytest.mark.parametrize("endpoint", ENDPOINTS)
def test_cross_project_task(
    client: TestClient,
    payload: dict[str, Any],
    endpoint: str,
) -> None:
    payload["tasks"][0]["project_id"] = str(uuid4())

    response = client.post(
        f"{PREFIX}/{endpoint}",
        json=payload,
    )

    assert response.status_code == 403


def test_cross_tenant_activity(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    payload["activities"][0]["organization_id"] = str(uuid4())

    response = client.post(
        f"{PREFIX}/project-health",
        json=payload,
    )

    assert response.status_code == 403


def test_cross_project_activity(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    payload["activities"][0]["project_id"] = str(uuid4())

    response = client.post(
        f"{PREFIX}/workload",
        json=payload,
    )

    assert response.status_code == 403


@pytest.mark.parametrize("endpoint", ENDPOINTS)
def test_empty_dataset(
    client: TestClient,
    payload: dict[str, Any],
    endpoint: str,
) -> None:
    payload["tasks"] = []
    payload["activities"] = []

    response = client.post(
        f"{PREFIX}/{endpoint}",
        json=payload,
    )

    assert response.status_code == 200

    result = response.json()

    if endpoint == "project-health":
        assert result["risk_level"] == "NO_DATA"

    elif endpoint == "workload":
        assert result["members"] == []

    elif endpoint == "cycle-time":
        assert result["average_hours"] is None

    elif endpoint == "delivery":
        assert result["on_time_delivery_rate"] is None


def test_duplicate_records(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    payload["tasks"] *= 2
    payload["activities"] *= 2

    response = client.post(
        f"{PREFIX}/project-health",
        json=payload,
    )

    assert response.status_code == 200

    summary = response.json()["summary"]

    assert summary["total_tasks"] == 3
    assert summary["total_activity_events"] == 2


def test_task_limit(
    client: TestClient,
    payload: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        "ANALYTICS_MAX_TASK_RECORDS",
        "1",
    )

    get_settings.cache_clear()

    response = client.post(
        f"{PREFIX}/project-health",
        json=payload,
    )

    assert response.status_code == 413


def test_activity_limit(
    client: TestClient,
    payload: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv(
        "ANALYTICS_MAX_ACTIVITY_RECORDS",
        "1",
    )

    get_settings.cache_clear()

    response = client.post(
        f"{PREFIX}/workload",
        json=payload,
    )

    assert response.status_code == 413


def test_storage_failure(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    with patch(
        "worksphere_analytics.api.services.analytics.open_storage",
        side_effect=StorageError("Sensitive storage information"),
    ):
        response = client.post(
            f"{PREFIX}/project-health",
            json=payload,
        )

    assert response.status_code == 503
    assert "Sensitive storage information" not in response.text


def test_unexpected_failure(
    client: TestClient,
    payload: dict[str, Any],
) -> None:
    with patch(
        "worksphere_analytics.api.routes.analytics.project_health",
        side_effect=RuntimeError("Sensitive internal information"),
    ):
        response = client.post(
            f"{PREFIX}/project-health",
            json=payload,
        )

    assert response.status_code == 500
    assert "Sensitive internal information" not in response.text
