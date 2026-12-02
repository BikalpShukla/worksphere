"""Benchmark the analytics HTTP application."""

import argparse
import json
import os
from pathlib import Path
from statistics import mean, median
from time import perf_counter
from uuid import UUID

from fastapi.testclient import TestClient

from worksphere_analytics.api.config import get_settings
from worksphere_analytics.api.main import create_app
from worksphere_analytics.models import TaskSnapshot
from worksphere_analytics.readers import read_csv

ROOT = Path(__file__).resolve().parents[1]

ENDPOINTS = (
    "project-health",
    "workload",
    "cycle-time",
    "delivery",
)


def create_payload(
    count: int,
) -> dict[str, object]:
    samples = list(
        read_csv(
            ROOT / "samples/input/tasks.csv",
            TaskSnapshot,
        )
    )

    tasks = []

    for index in range(count):
        template = samples[index % len(samples)]

        task = template.model_copy(
            update={
                "id": UUID(int=index + 1),
            }
        )

        tasks.append(task.model_dump(mode="json"))

    return {
        "organization_id": str(samples[0].organization_id),
        "project_id": str(samples[0].project_id),
        "as_of_date": "2026-12-02",
        "tasks": tasks,
        "activities": [],
    }


def benchmark(
    count: int,
    iterations: int,
) -> None:
    os.environ["ANALYTICS_SERVICE_API_KEY"] = "a" * 64
    os.environ["ANALYTICS_ENVIRONMENT"] = "test"
    os.environ["ANALYTICS_MAX_TASK_RECORDS"] = "10000"
    os.environ["ANALYTICS_MAX_REQUEST_BYTES"] = "16777216"

    get_settings.cache_clear()

    payload = create_payload(count)

    encoded = json.dumps(payload).encode("utf-8")

    results = []

    with TestClient(
        create_app(),
        headers={
            "X-Service-Key": "a" * 64,
            "Content-Type": "application/json",
        },
    ) as client:
        for endpoint in ENDPOINTS:
            url = f"/api/v1/analytics/{endpoint}"

            warmup = client.post(
                url,
                content=encoded,
            )

            warmup.raise_for_status()

            durations = []

            for _ in range(iterations):
                started = perf_counter()

                response = client.post(
                    url,
                    content=encoded,
                )

                elapsed = perf_counter() - started

                response.raise_for_status()

                result = response.json()

                if endpoint == "project-health":
                    assert result["summary"]["total_tasks"] == count

                elif endpoint == "workload":
                    assigned = sum(
                        member["total_tasks"] for member in result["members"]
                    )

                    assert assigned + result["unassigned_active_tasks"] == count

                elif endpoint == "cycle-time" or endpoint == "delivery":
                    assert result["completed_tasks"] == (count + 2) // 3

                durations.append(elapsed * 1000)

            results.append(
                {
                    "endpoint": endpoint,
                    "task_records": count,
                    "iterations": iterations,
                    "average_ms": round(mean(durations), 2),
                    "median_ms": round(median(durations), 2),
                    "maximum_ms": round(max(durations), 2),
                    "correctness": "passed",
                }
            )

    print(
        json.dumps(
            {
                "payload_bytes": len(encoded),
                "results": results,
            },
            indent=2,
        )
    )


def main() -> None:
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--records",
        type=int,
        default=1000,
    )

    parser.add_argument(
        "--iterations",
        type=int,
        default=5,
    )

    args = parser.parse_args()

    if not 1 <= args.records <= 10000:
        parser.error("Records must be between 1 and 10000.")

    if not 1 <= args.iterations <= 100:
        parser.error("Iterations must be between 1 and 100.")

    benchmark(
        args.records,
        args.iterations,
    )


if __name__ == "__main__":
    main()
