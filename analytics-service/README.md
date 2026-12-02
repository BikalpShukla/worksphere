# WorkSphere Analytics

A reusable Python package for streaming task and activity export processing.

## Requirements

- Python 3.13
- SQLite (Python standard library)
- Pydantic

## Installation

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
```

## Run analytics

```powershell
python -m worksphere_analytics --organization-id aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa --as-of 2026-12-02 --tasks samples/input/tasks.csv --activities samples/input/activity.jsonl --output samples/output
```

## Supported inputs

- CSV
- JSON Lines (.jsonl and .ndjson)

Records are validated using Pydantic models aligned with the WorkSphere task and activity export schemas.

## Generated reports

- summary.json
- summary.csv
- overdue_tasks.csv
- member_activity.csv

## Validation

```powershell
python -m ruff check .
python -m ruff format --check .
python -m mypy
python -m pytest --cov=worksphere_analytics --cov-report=term-missing
```

## Benchmark

```powershell
python benchmarks/benchmark_processing.py --records 10000
python benchmarks/benchmark_processing.py --records 100000
```

## Security

The package rejects records belonging to unexpected organizations, uses parameterized SQL, handles known input and storage errors without exposing raw records, and applies spreadsheet formula injection mitigation to task titles.

Organization scope validation does not replace caller authentication or authorization.

## Limitations

- Analytics are based on the supplied snapshots, not reconstructed historical state.
- Temporary SQLite storage requires sufficient disk space.
- Activity counts do not directly measure employee productivity or work quality.
- The benchmark measures Python-tracked memory, not total process memory.
- The input contract requires projected task and activity fields.
- Reports contain organization data and must be stored in an access-controlled location.
## FastAPI Analytics Service

The package includes an independently deployable
FastAPI analytics microservice.

See [Analytics API documentation](../docs/analytics-api.md)
for configuration, endpoints, security, testing,
benchmarking and Docker deployment.