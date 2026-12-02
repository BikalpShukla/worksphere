# WorkSphere Analytics Microservice

## Assessment 06

Independent FastAPI microservice for project health,
workload distribution, cycle-time and delivery analytics.

## Technology Stack

- Python 3.13
- FastAPI and Uvicorn
- Pydantic and Pydantic Settings
- SQLite temporary processing storage
- Pytest and HTTP TestClient
- Docker multi-stage deployment

## Architecture

The trusted Express backend is intended to authorize
users and tenant resources before invoking the analytics
service using an internal service API key.

The analytics service validates organization and project
ownership within the supplied dataset.

Existing analytics processing modules are reused for
deduplication, productivity and overdue calculations.

## Local Setup

From the analytics-service directory:

    py -3.13 -m venv .venv
    .\.venv\Scripts\Activate.ps1
    python -m pip install -e ".[dev]"

Copy .env.example to .env and configure a randomly
generated service key containing at least 32 characters.

Start the application:

    python -m uvicorn worksphere_analytics.api.main:app --host 127.0.0.1 --port 8000

## Authentication

Protected analytics endpoints require:

    X-Service-Key: <configured-service-key>

The key must never be exposed to browser clients,
committed to Git, or included in application logs.

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | /health | Liveness |
| GET | /ready | Storage readiness |
| GET | /api/v1/analytics/status | Protected status |
| POST | /api/v1/analytics/project-health | Progress and risk |
| POST | /api/v1/analytics/workload | Member workload |
| POST | /api/v1/analytics/cycle-time | Completion duration |
| POST | /api/v1/analytics/delivery | Delivery performance |

## API Documentation

- Swagger UI: /docs
- ReDoc: /redoc
- OpenAPI specification: /openapi.json

A synthetic request example is available at:

    samples/input/analytics-request.json

## Request Limits

- Default task records: 10000
- Default activity records: 20000
- Default request size: 16 MiB

Record limits and byte limits are independently enforced.

## Metric Definitions

### Project Health

Cancelled tasks are excluded from eligible tasks.

Overdue and blocked rates use active tasks as
their denominator.

Risk classifications:

- NO_DATA: no eligible tasks
- HIGH: overdue rate >= 30% or blocked rate >= 25%
- MEDIUM: overdue or blocked tasks exist below HIGH thresholds
- LOW: no overdue or blocked tasks

These thresholds are configurable design candidates,
currently implemented as fixed heuristic values.

### Workload

Tasks are grouped by assignee membership.
Cancelled tasks are excluded.

Unassigned active tasks are reported separately.
Activity-only members are included.

### Cycle-Time

Completion duration is measured from task creation
to completion. Average, minimum and maximum durations
are reported in hours.

### Delivery

On-time delivery is calculated using completed tasks
with deadlines. Completion dates use UTC.

Tasks without deadlines are excluded from the
on-time delivery denominator.

## Error Handling

- 400: Invalid content length
- 401: Invalid service credentials
- 403: Organization or project mismatch
- 413: Request limit exceeded
- 422: Invalid payload or analytics records
- 500: Unexpected internal failure
- 503: Storage unavailable

Client-facing errors do not expose internal exceptions
or credentials.

## Testing

    python -m ruff check .
    python -m ruff format --check .
    python -m mypy
    python -m pip check
    python -m pytest --cov=worksphere_analytics --cov-report=term-missing

## Performance Benchmark

    python benchmarks/benchmark_api.py --records 1000 --iterations 5
    python benchmarks/benchmark_api.py --records 10000 --iterations 5

The benchmark measures in-process HTTP request handling,
validation, temporary storage and analytics calculation.

It does not measure external network latency or
production concurrent load.

## Docker Deployment

From the analytics-service directory:

    docker compose up -d --build
    docker compose ps
    docker compose logs analytics

The service runs as a non-root user with a read-only
root filesystem and temporary writable storage.

The default host port is bound to loopback only.

Stop the service:

    docker compose down

## Limitations

- The API accepts bounded JSON arrays, not streaming HTTP input.
- Cycle-time is creation-to-completion duration.
- Risk thresholds are heuristic rather than predictive.
- Tenant authorization against PostgreSQL is delegated
  to the future trusted backend integration.
- Shared service-key rotation is not automated.
- Historical task-state reconstruction is not supported.
- Production TLS, monitoring and distributed load testing
  remain deployment-stage responsibilities.
- Per-request limits do not guarantee a global memory bound.
## Verified Test and Deployment Results

Validation date: 2026-12-02

### Automated Validation

- Python version: 3.13.3
- Automated tests: 216 passed
- Test execution time: 6.98 seconds
- Combined code coverage: 95.90%
- Ruff lint: passed
- Ruff formatting: 54 files passed
- Mypy strict checking: 35 source files passed
- Dependency validation: passed

### API Performance Benchmark

Each endpoint was benchmarked with five iterations.

| Endpoint | 1000 records | 10000 records |
|----------|-------------:|--------------:|
| Project health | 77.72 ms | 380.06 ms |
| Workload | 95.51 ms | 381.58 ms |
| Cycle-time | 56.95 ms | 336.39 ms |
| Delivery | 57.73 ms | 373.00 ms |

All benchmark correctness assertions passed.

These results represent in-process HTTP benchmarks,
not production network or concurrent load testing.

### Docker Deployment Verification

- Docker Engine: 28.3.0
- Docker Compose: 2.38.1
- Multi-stage image build: passed
- Container startup: passed
- Health endpoint: passed
- Readiness endpoint: passed
- Non-root runtime user: analytics (UID 999)
- Host binding: 127.0.0.1:8000
- All four analytics endpoints: passed

The service was independently deployed and tested
using synthetic task and activity records.