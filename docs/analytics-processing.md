# Assessment 05 — Advanced Python Processing

## Objective

Process large task and activity exports, calculate productivity metrics, identify overdue tasks, and generate CSV and JSON reports without loading the entire dataset into memory.

## Architecture

CSV/JSONL readers → Pydantic validation → Organization scope validation → Temporary SQLite storage → Streaming aggregation → Report generation.

## Design decisions

- Python generators provide incremental record processing.
- SQLite provides disk-backed deduplication and temporary storage.
- PostgreSQL remains the primary application database.
- The latest task version is retained.
- Conflicting records matching the currently stored task version are rejected.
- Activity events are deduplicated by event ID and event key.
- Processing transactions are committed every 1,000 input records.
- Temporary storage is cleaned up when the processing context exits.

## Metric definitions

| Metric | Definition |
|---|---|
| Completion rate | Completed tasks divided by non-cancelled tasks, multiplied by 100 |
| Overdue tasks | Non-terminal tasks with a deadline before the reference date |
| Days overdue | Reference date minus task deadline |
| Average completion hours | Mean elapsed time from creation to completion |
| On-time completion rate | On-time completed tasks divided by completed tasks with deadlines |
| Member activity | Unique activity events attributed to a membership |

Deadline comparisons use UTC calendar dates.

## Error handling

Invalid records, unsupported formats, tenant mismatches, conflicting duplicates, storage failures, and report generation failures are handled through domain-specific exceptions.

## Verification

Automated tests cover models, readers, tenant isolation, duplicate detection, productivity metrics, overdue analysis, report generation, and CLI integration.

Run the full test suite and performance benchmark using the commands documented in analytics-service/README.md.

## Known limitations

The processor does not reconstruct historical snapshots or validate all relationships against the live PostgreSQL database. Older ignored task versions are not retained for conflict checking. Report files are staged before publication, but publishing multiple files is not a single atomic transaction. Individual record size limits and total process memory measurements remain future hardening items.

## Verified Test and Benchmark Results

Validation date: 2026-12-02
Environment: Windows, Python 3.13.3, SQLite 3.49.1

- Automated tests: 155 passed
- Combined coverage: 97.29%
- Ruff lint and formatting: Passed
- Mypy: 22 source files passed
- Dependency validation: Passed
- CSV/JSON report generation: Passed

| Records | Time | Peak Python Memory | Correctness |
|---|---|---|---|
| 20,000 | 1.940s | 0.625 MiB | Passed |
| 200,000 | 17.825s | 1.027 MiB | Passed |

The benchmark measures Python-tracked allocations
during processing, not total process memory.