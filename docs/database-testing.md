
# WorkSphere - Database Testing Documentation

## 1. Overview

WorkSphere uses automated database integration testing
to verify the correctness, integrity, isolation and
reliability of its PostgreSQL database implementation.

The testing strategy combines:

- Backend unit testing.
- Backend API testing.
- Real PostgreSQL integration testing.
- Database constraint verification.
- Tenant isolation testing.
- Transaction and concurrency testing.
- Idempotency and deduplication testing.
- Database timeout testing.
- Database error handling verification.

Database integration tests execute against a real
PostgreSQL instance rather than a mocked database.

## 2. Testing Objectives

- Verify database connectivity.
- Verify database schema and migration status.
- Validate primary and foreign key relationships.
- Enforce unique and CHECK constraints.
- Prevent invalid cross-tenant relationships.
- Verify transaction atomicity.
- Verify transaction rollback.
- Prevent silent concurrent task overwrites.
- Preserve activity history during task updates.
- Prevent duplicate event and notification records.
- Verify request idempotency constraints.
- Verify statement and lock timeout behaviour.
- Verify database recovery after failed operations.
- Verify sanitized database error mapping.
- Protect development data during automated testing.

## 3. Testing Technology Stack

| Technology | Responsibility |
|---|---|
| Vitest | Automated test execution |
| Supertest | Backend HTTP API testing |
| PostgreSQL 16 | Real database integration testing |
| Prisma ORM 7.10.1 | Database access and transactions |
| Prisma PostgreSQL Adapter | PostgreSQL driver integration |
| Docker Compose | Isolated database infrastructure |
| TypeScript | Type-safe test implementation |
| V8 Coverage | Backend unit test coverage |

## 4. Test Environment Isolation

Development and integration testing use separate
PostgreSQL databases.

| Property | Development | Testing |
|---|---|---|
| Database | worksphere | worksphere_test |
| Host | 127.0.0.1 | 127.0.0.1 |
| Port | 5433 | 5434 |
| Environment file | .env | .env.test |
| Compose file | compose.yaml | compose.test.yaml |
| Seed execution | Explicitly enabled only | Disabled |
| Persistent volume | Development volume | Test volume |

The integration test configuration validates:

- NODE_ENV is test.
- Database protocol is PostgreSQL.
- Database host is 127.0.0.1.
- Database port is 5434.
- Database name is worksphere_test.
- Database user is worksphere_test_user.
- Database schema is public.

The database helper also verifies the actual connected
database identity using PostgreSQL queries.

Integration testing must not proceed when the expected
database identity does not match.

Development seed execution is disabled in the
test environment.

## 5. Test Directory Structure

```text
backend/
├── tests/
│   ├── api.test.ts
│   ├── database.test.ts
│   ├── database-error.test.ts
│   ├── database-raw-error.test.ts
│   ├── environment-isolation.test.ts
│   ├── env.test.ts
│   ├── readiness.test.ts
│   ├── server.test.ts
│   ├── setup.ts
│   └── integration/
│       ├── setup.ts
│       ├── helpers/
│       │   ├── database.helper.ts
│       │   └── fixtures.helper.ts
│       ├── database-connectivity.test.ts
│       ├── foreign-key.test.ts
│       ├── unique-constraint.test.ts
│       ├── check-constraint.test.ts
│       ├── tenant-isolation.test.ts
│       ├── transaction.test.ts
│       ├── concurrent-task-update.test.ts
│       ├── idempotency.test.ts
│       ├── database-timeout.test.ts
│       └── database-error-mapping.test.ts
├── vitest.config.mts
├── vitest.integration.config.mts
├── tsconfig.test.json
└── prisma.test.config.ts
```

The directory structure highlights database-related
tests and supporting configuration files.

Additional backend unit and API tests may exist
outside the listed files.

## 6. Test Configuration

### 6.1 Unit and API Test Configuration

Configuration file:

`backend/vitest.config.mts`

Responsibilities:

- Execute backend unit and API tests.
- Initialize isolated unit test environment variables.
- Exclude PostgreSQL integration tests.
- Clear and restore test mocks.
- Generate V8 coverage reports.
- Exclude generated Prisma code from coverage.

Unit tests use a deliberately non-operational
database connection configuration where applicable.

Database dependencies are mocked where required.

This configuration reduces accidental database access
but does not provide operating-system-level network
isolation.

### 6.2 Integration Test Configuration

Configuration file:

`backend/vitest.integration.config.mts`

| Setting | Value |
|---|---|
| Test environment | Node.js |
| Test directory | tests/integration |
| Test timeout | 20000 ms |
| Hook timeout | 30000 ms |
| File parallelism | Disabled |
| Test isolation | Enabled |
| Clear mocks | Enabled |
| Restore mocks | Enabled |

Integration tests use the isolated PostgreSQL database
configured through .env.test.

File-level parallel execution is disabled to reduce
interference between database integration suites.

Concurrency tests explicitly create competing
database operations within individual test cases.

## 7. Reusable Database Test Helpers

### 7.1 Database Connection Helper

File:

`tests/integration/helpers/database.helper.ts`

Responsibilities:

- Validate the expected test database configuration.
- Connect to the PostgreSQL test database.
- Verify the connected database name.
- Verify the connected database user.
- Verify the active database schema.
- Disconnect safely after testing.

### 7.2 Test Fixture Helper

File:

`tests/integration/helpers/fixtures.helper.ts`

The reusable tenant fixture creates:

- User.
- Organization.
- Membership.
- Team.
- TeamMember.
- Project.
- ProjectMember.
- Milestone.
- Task.

Unique fixture identifiers reduce collisions
between test cases.

### 7.3 Transaction-Based Test Isolation

The withTestTransaction helper executes test operations
inside an interactive Prisma transaction.

After successful execution, a controlled rollback
prevents temporary fixture records from remaining
in the test database.

Unexpected errors are propagated rather than
silently ignored.

Tests requiring committed records use explicit
fixture creation and cleanup.

Abrupt process termination may leave committed
test records and requires investigation.

## 8. Database Integration Test Inventory

| Test suite | Test cases |
|---|---:|
| Database connectivity | 10 |
| Foreign key constraints | 17 |
| Unique constraints | 16 |
| CHECK constraints | 36 |
| Tenant isolation | 32 |
| Transaction management | 8 |
| Concurrent task updates | 8 |
| Idempotency and deduplication | 16 |
| Database timeouts | 10 |
| Database error mapping | 10 |
| Total | 163 |

All 163 integration tests passed during the
final database foundation verification.

## 9. Database Connectivity Testing

File:

`tests/integration/database-connectivity.test.ts`

Total test cases: 10.

Verified behaviours:

- Test environment configuration.
- Connected database name.
- Connected database user.
- Successful SQL query execution.
- Database health check.
- PostgreSQL major version.
- Application table count.
- Applied migration history.
- Configured statement timeout.
- Configured lock timeout.

The database contains 19 application tables and
one Prisma migration history table.

## 10. Foreign Key Constraint Testing

File:

`tests/integration/foreign-key.test.ts`

Total test cases: 17.

Verified behaviours include:

- Creation of valid related records.
- Rejection of nonexistent user references.
- Rejection of nonexistent organization references.
- Rejection of invalid team references.
- Rejection of invalid project references.
- Rejection of invalid milestone references.
- Rejection of invalid parent task references.
- Rejection of invalid task assignee references.
- Rejection of invalid comment relationships.
- Rejection of invalid attachment relationships.
- Rejection of invalid invitation creator relationships.
- Prevention of deletion of referenced records.
- Rollback of temporary test fixtures.

Expected Prisma error for foreign key violations:

`P2003`

Referential integrity is enforced by PostgreSQL.

## 11. Unique Constraint Testing

File:

`tests/integration/unique-constraint.test.ts`

Total test cases: 16.

Verified behaviours include:

- Unique user email addresses.
- Unique organization slugs.
- Unique organization memberships.
- Tenant-scoped team names.
- Tenant-scoped project keys.
- Unique team membership associations.
- Unique project membership associations.
- Unique invitation token hashes.
- Prevention of duplicate pending invitations.
- Creation of new invitations after revocation.
- Independent invitation uniqueness across tenants.
- Unique attachment storage keys.
- Unique refresh token hashes.

Expected Prisma error for unique constraint violations:

`P2002`

## 12. CHECK Constraint Testing

File:

`tests/integration/check-constraint.test.ts`

Total test cases: 36.

The tests verify custom PostgreSQL CHECK constraints
using raw database operations.

Invalid values are rejected by PostgreSQL rather
than relying exclusively on application validation.

Expected Prisma raw query error:

`P2010`

Expected PostgreSQL SQLSTATE:

`23514`

Tests verify the expected constraint names in
database error metadata.

## 13. Tenant Isolation Testing

File:

`tests/integration/tenant-isolation.test.ts`

Total test cases: 32.

The test suite creates independent tenant fixtures
and verifies that invalid relationships between
different organizations are rejected.

Covered relationships include:

- Team membership.
- Project team assignment.
- Project manager and creator.
- Project membership.
- Milestone project and creator.
- Task project, milestone and parent task.
- Task assignee and creator.
- Comment task and author.
- Attachment task and uploader.
- Invitation inviter.
- Activity event project, task and actor.
- Audit event actor membership.
- Workflow project and creator.
- Notification recipient.
- Idempotency record actor.

Additional tests verify:

- Valid tenant-owned relationships.
- Organization-scoped record queries.
- Rejection of task relationships across projects.

Database-level tenant isolation does not establish
authenticated user permissions.

Resource-level authorization and API-level tenant
isolation require separate application tests.

Not every possible tenant-aware foreign key
relationship has a dedicated negative test case.

## 14. Transaction Management Testing

File:

`tests/integration/transaction.test.ts`

Total test cases: 8.

Verified behaviours:

1. Successful transaction commit.
2. Rollback after an explicit application failure.
3. Rollback after a unique constraint violation.
4. Rollback after a foreign key violation.
5. Atomic task, activity and outbox persistence.
6. Rollback of related writes after transaction failure.
7. Rollback after a duplicate outbox event.
8. Successful retry of an operation after rollback.

These tests verify database atomicity and
transaction recovery behaviour.

They do not implement a general automatic
transaction retry mechanism.

## 15. Concurrent Task Update Testing

File:

`tests/integration/concurrent-task-update.test.ts`

Total test cases: 8.

Verified behaviours:

- Successful version-controlled task update.
- Rejection of stale task versions.
- Two competing updates with one successful update.
- Five competing updates with one successful update.
- Preservation of the successful activity history.
- Prevention of duplicate related event records.
- Successful update after refreshing the task version.
- Rollback after duplicate activity event creation.

The task version is incremented atomically using
a conditional database update.

The task update and related activity, outbox and
notification records are persisted in one transaction.

The concurrency tests use test-local transactional
operations.

Production task service implementation and HTTP-level
concurrency handling remain pending.

## 16. Idempotency and Deduplication Testing

File:

`tests/integration/idempotency.test.ts`

Total test cases: 16.

Verified behaviours include:

- Idempotency record creation.
- Duplicate request key rejection.
- Duplicate key rejection with a different request hash.
- Independent keys across operations.
- Independent keys across tenants.
- Independent keys across actor memberships.
- Completed response persistence.
- Activity event deduplication.
- Outbox event deduplication.
- Notification deduplication.
- Independent notification keys across channels.
- Independent notification keys across recipients.
- Independent notification keys across tenants.
- Shared correlation identifiers across event records.

These tests verify database uniqueness and
response persistence mechanisms.

They do not verify complete HTTP request replay,
concurrent idempotency acquisition, expired record
cleanup or background job retry behaviour.

## 17. Database Timeout Testing

File:

`tests/integration/database-timeout.test.ts`

Total test cases: 10.

Configured database timeouts:

| Setting | Value |
|---|---:|
| Connection timeout | 5000 ms |
| Idle timeout | 30000 ms |
| Statement timeout | 5000 ms |
| Lock timeout | 2000 ms |

Verified behaviours:

- Statement timeout configuration.
- Lock timeout configuration.
- Successful normal database queries.
- Cancellation of long-running statements.
- Database recovery after statement timeout.
- Cancellation of competing lock acquisition.
- Lock release after transaction commit.
- Lock release after transaction rollback.
- Database recovery after repeated lock failures.
- Database health after timeout operations.

PostgreSQL advisory locks are used to create
controlled lock contention.

Expected PostgreSQL SQLSTATE values:

| Condition | SQLSTATE |
|---|---|
| Statement cancellation | 57014 |
| Lock unavailable or timeout | 55P03 |

Observed verification durations:

| Operation | Observed duration |
|---|---:|
| Statement timeout | 5022 ms |
| Lock timeout | 2027 ms |

Observed durations may vary with machine load,
driver overhead and database scheduling.

## 18. Database Error Mapping Testing

File:

`tests/integration/database-error-mapping.test.ts`

Total test cases: 10.

The integration tests generate actual PostgreSQL
and Prisma errors to verify application error mapping.

| Database condition | Application error code | HTTP status |
|---|---|---:|
| Duplicate resource | DUPLICATE_RESOURCE | 409 |
| Foreign key conflict | FOREIGN_KEY_CONFLICT | 409 |
| Missing resource | RESOURCE_NOT_FOUND | 404 |
| Constraint violation | DATABASE_CONSTRAINT_VIOLATION | 409 |
| Statement timeout | DATABASE_STATEMENT_TIMEOUT | 503 |
| Lock timeout | DATABASE_LOCK_TIMEOUT | 503 |

Additional verification includes:

- Raw SQL unique constraint violations.
- Raw SQL foreign key violations.
- Unsupported database error handling.
- Successful normal database operations.

Backend unit tests additionally verify supported
Prisma and PostgreSQL error classifications.

Integration tests verify mapped application error
codes and status properties.

They do not establish end-to-end HTTP responses
for every raw PostgreSQL error condition.

## 19. Database Error Security

Database errors may contain sensitive internal
implementation details.

The application error mapper converts supported
database errors into controlled application errors.

Unknown errors are handled by the generic
application error middleware.

Error responses must not expose:

- Database credentials.
- Internal SQL statements.
- Sensitive database values.
- Internal stack traces.
- Database connection strings.

Unit tests verify supported error mapping and
sanitized application error responses.

Timeout classification currently depends on
PostgreSQL error metadata and English message text.

## 20. Running Database Tests

### 20.1 Start the Test Database

From the repository root:

```powershell
docker compose -f compose.test.yaml up -d postgres-test

docker compose -f compose.test.yaml ps
```

Wait until the test database is healthy.

### 20.2 Validate and Apply Migrations

From the backend directory:

```powershell
npm run db:generate

npm run db:test:validate

npm run db:test:migrate

npm run db:test:status
```

### 20.3 Execute All Integration Tests

```powershell
npm run test:integration
```

### 20.4 Execute a Specific Test Suite

```powershell
npm run test:integration -- tests/integration/tenant-isolation.test.ts
```

### 20.5 Execute Concurrency Tests

```powershell
npm run test:integration -- tests/integration/concurrent-task-update.test.ts
```

### 20.6 Execute Idempotency Tests

```powershell
npm run test:integration -- tests/integration/idempotency.test.ts
```

### 20.7 Execute Timeout Tests

```powershell
npm run test:integration -- tests/integration/database-timeout.test.ts
```

### 20.8 Execute Database Error Mapping Tests

```powershell
npm run test:integration -- tests/integration/database-error-mapping.test.ts
```

### 20.9 Execute Backend Unit and API Tests

```powershell
npm test
```

### 20.10 Execute Type Checking and Build

```powershell
npm run typecheck

npm run typecheck:test

npm run typecheck:seed

npm run build
```

## 21. Test Coverage

Execute backend coverage:

```powershell
npm run test:coverage
```

Coverage report:

`backend/coverage/index.html`

Verified backend unit coverage:

| Metric | Coverage |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

The coverage report applies to the currently configured
backend source files.

Generated Prisma code and PostgreSQL integration
tests are excluded from this unit coverage scope.

Coverage does not establish that all future application
features or production scenarios have been tested.

## 22. Test Data Cleanup Verification

The final integration test execution verified that
all 19 application tables in the test database
contained zero remaining records.

Development seed record counts remained unchanged.

| Verification | Result |
|---|---:|
| Test application tables | 19 |
| Remaining test records | 0 |
| Development seed records | 105 |

The Prisma migration history table is excluded
from application data cleanup.

Integration tests must not delete development
database records or migration history.

## 23. Final Automated Testing Results

Verification date: 29 November 2026.

| Test category | Test files | Passed |
|---|---:|---:|
| Backend unit and API tests | 12 | 210 |
| PostgreSQL integration tests | 10 | 163 |
| Frontend tests | 6 | 40 |
| Total | 28 | 413 |

Additional verification:

| Verification | Result |
|---|---|
| Backend type checking | Passed |
| Test type checking | Passed |
| Backend production build | Passed |
| Development Prisma validation | Passed |
| Test Prisma validation | Passed |
| Development migration status | Up to date |
| Test migration status | Up to date |
| Development database health | Healthy |
| Test database health | Healthy |
| Backend dependency audit | Zero known vulnerabilities |

These results represent the current implementation
snapshot and must be updated after relevant changes.

## 24. Known Testing Limitations

The following scenarios remain pending:

- Complete production authentication testing.
- Resource-level authorization testing.
- API-level tenant isolation testing.
- Production task service concurrency testing.
- HTTP-level stale version conflict testing.
- Concurrent idempotency request acquisition.
- HTTP-level idempotency response replay.
- Idempotency expiration and cleanup.
- Refresh token rotation concurrency testing.
- Invitation acceptance concurrency testing.
- Workflow execution testing.
- Background job retry and backoff testing.
- Dead-letter queue testing.
- Worker restart recovery testing.
- External webhook deduplication testing.
- Complete end-to-end browser testing.
- Production database load testing.
- Production backup and restore testing.
- Production database failover testing.
- Independent clean-clone and Linux verification.

The current test suite verifies the database foundation
and does not represent complete WorkSphere assessment
or production readiness.

## 25. Related Documentation

- [Database Design](database-design.md)
- [Database Entity Relationship Diagram](database-erd.md)
- [Database Setup and Migration Guide](database-setup.md)
- [Frontend Testing](frontend-testing.md)
