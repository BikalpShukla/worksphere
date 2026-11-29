
# WorkSphere - Database Setup and Migration Guide

## 1. Overview

WorkSphere uses PostgreSQL as its primary relational
database and Prisma ORM for database access, schema
management and migrations.

The database infrastructure supports:

- Multi-tenant organization management.
- User identity and membership management.
- Project and task management.
- Authentication session persistence.
- Activity and audit history.
- Workflow automation.
- Notification persistence.
- Transactional outbox events.
- Request idempotency.

Development and integration testing use separate
PostgreSQL containers and databases.

## 2. Prerequisites

Install the following tools before configuring
the database:

| Technology | Verified Version |
|---|---|
| Node.js | 22.19.0 |
| npm | 11.5.2 |
| Docker | 28.3.0 |
| Docker Compose | 2.38.1 |
| PostgreSQL | 16 |
| Prisma ORM | 7.10.1 |
| Prisma Client | 7.10.1 |
| Prisma PostgreSQL Adapter | 7.10.1 |
| PostgreSQL Node.js Driver | 8.23.1 |
| Git | 2.45.1 |

Verify the installed tools:

```powershell
node --version
npm --version
docker --version
docker compose version
git --version
docker info
```

Docker Desktop must be running before starting
the database containers.

A separate PostgreSQL installation on the host
machine is not required.

## 3. Database Directory Structure

```text
WorkSphere/
├── .env.example
├── .env.test.example
├── .env
├── .env.test
├── compose.yaml
├── compose.test.yaml
├── backend/
│   ├── package.json
│   ├── package-lock.json
│   ├── prisma7.config.ts
│   ├── prisma.test.config.ts
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── migrations/
│   ├── scripts/
│   │   └── verify-database-timeouts.ts
│   ├── src/
│   │   ├── config/
│   │   │   ├── env.ts
│   │   │   └── database.ts
│   │   ├── errors/
│   │   │   └── database-error.mapper.ts
│   │   └── generated/
│   │       └── prisma/
│   ├── tests/
│   │   └── integration/
│   └── vitest.integration.config.mts
└── docs/
    ├── database-design.md
    ├── database-erd.md
    └── database-setup.md
```

The generated Prisma client is created locally
and is excluded from version control.

Environment files containing credentials are
also excluded from version control.

## 4. Database Environments

| Property | Development | Testing |
|---|---|---|
| Database name | worksphere | worksphere_test |
| Database host | 127.0.0.1 | 127.0.0.1 |
| Host port | 5433 | 5434 |
| Container port | 5432 | 5432 |
| Database schema | public | public |
| Environment file | .env | .env.test |
| Compose file | compose.yaml | compose.test.yaml |
| Compose service | postgres | postgres-test |
| Seed execution | Explicitly enabled only | Disabled |

The development and test environments use separate:

- PostgreSQL containers.
- Database credentials.
- Host ports.
- Persistent volumes.
- Docker networks.
- Prisma configuration files.

This separation prevents integration tests from
accidentally modifying development data.

## 5. Environment Configuration

Run the following commands from the repository root.

Create the local development environment file
if it does not already exist:

```powershell
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}
```

Create the test environment file:

```powershell
if (-not (Test-Path .env.test)) {
    Copy-Item .env.test.example .env.test
}
```

Do not overwrite existing environment files
without reviewing their contents.

### 5.1 Development Environment

Configure the following variables in `.env`:

```dotenv
NODE_ENV=development
PORT=5000
CORS_ORIGIN=http://localhost:3000

POSTGRES_DB=worksphere
POSTGRES_USER=worksphere_user
POSTGRES_PASSWORD=REPLACE_WITH_LOCAL_PASSWORD
POSTGRES_HOST=127.0.0.1
POSTGRES_PORT=5433

DATABASE_URL="postgresql://worksphere_user:REPLACE_WITH_LOCAL_PASSWORD@127.0.0.1:5433/worksphere?schema=public"

DATABASE_POOL_MAX=10
DATABASE_CONNECTION_TIMEOUT_MS=5000
DATABASE_IDLE_TIMEOUT_MS=30000
DATABASE_STATEMENT_TIMEOUT_MS=5000
DATABASE_LOCK_TIMEOUT_MS=2000

ALLOW_DATABASE_SEED=false
SEED_PASSWORD=
```

Replace the password placeholder with a suitable
local development password.

The PostgreSQL password and DATABASE_URL credentials
must match.

Passwords containing reserved URL characters must
be percent-encoded in DATABASE_URL.

### 5.2 Test Environment

The `.env.test.example` file provides disposable
local testing credentials.

The expected test database identity is:

- Host: 127.0.0.1
- Port: 5434
- Database: worksphere_test
- User: worksphere_test_user
- Schema: public

The test configuration requires:

```dotenv
NODE_ENV=test
ALLOW_DATABASE_SEED=false
```

The test database configuration validates the
database identity before integration tests execute.

Test credentials must never be reused in production.

## 6. Start the Development Database

From the repository root:

```powershell
docker compose up -d postgres
```

Verify the container:

```powershell
docker compose ps
```

Wait until the PostgreSQL container reports
a healthy status.

Verify PostgreSQL readiness:

```powershell
docker compose exec -T postgres pg_isready -U worksphere_user -d worksphere
```

Verify database connectivity:

```powershell
docker compose exec -T postgres psql -U worksphere_user -d worksphere -c "SELECT current_database(), current_user;"
```

Expected database:

```text
worksphere
```

Expected database user:

```text
worksphere_user
```

## 7. Install Backend Dependencies

From the repository root:

```powershell
cd backend

npm ci
```

The package-lock.json file provides reproducible
dependency installation.

Verify Prisma and PostgreSQL dependencies:

```powershell
npm ls prisma @prisma/client @prisma/adapter-pg pg
```

Verify dependency security:

```powershell
npm audit
```

Dependency audit results may change as new
security advisories become available.

## 8. Generate the Prisma Client

From the backend directory:

```powershell
npm run db:generate
```

The generated Prisma client is located at:

```text
backend/src/generated/prisma/
```

Regenerate the Prisma client after:

- Cloning the repository.
- Installing backend dependencies.
- Modifying the Prisma schema.
- Applying relevant schema changes.
- Updating Prisma dependencies.

Do not manually modify generated Prisma files.

## 9. Database Schema Validation

From the backend directory:

```powershell
npx prisma validate --config prisma7.config.ts
```

Expected result:

```text
The schema at prisma/schema.prisma is valid
```

The authoritative Prisma schema is located at:

```text
backend/prisma/schema.prisma
```

The schema currently contains:

- 19 application models.
- 13 enums.
- Tenant-aware relationships.
- Primary and foreign key definitions.
- Unique constraints.
- Database indexes.

Additional PostgreSQL-specific constraints are
maintained in migration SQL.

## 10. Database Migrations

### 10.1 Initial Migration

The initial migration is:

```text
20261129113245_initial_schema
```

Migration location:

```text
backend/prisma/migrations/
20261129113245_initial_schema/migration.sql
```

The migration creates the initial physical
database schema, including custom PostgreSQL
constraints and indexes.

### 10.2 Apply Existing Migrations

For a newly configured development database,
apply committed migrations:

```powershell
npx prisma migrate deploy --config prisma7.config.ts
```

Generate the Prisma client:

```powershell
npm run db:generate
```

Verify migration status:

```powershell
npm run db:status
```

Expected result:

```text
Database schema is up to date!
```

### 10.3 Create Future Development Migrations

When a schema change is required:

1. Update schema.prisma.
2. Validate the Prisma schema.
3. Create a new development migration.
4. Review the generated migration SQL.
5. Apply and verify the migration.
6. Regenerate the Prisma client.
7. Run relevant automated tests.
8. Commit the schema and migration together.

To create a migration for review:

```powershell
npm run db:migrate -- --name descriptive_migration_name --create-only
```

Review the generated SQL before applying it.

Apply the reviewed development migration:

```powershell
npm run db:migrate

npm run db:generate

npm run db:status
```

Previously applied migrations must not be
modified retrospectively.

Do not use prisma db push as a replacement
for the committed migration history.

Do not accept destructive database reset
prompts without reviewing the affected data.

### 10.4 Verified Database Structure

| Database Object | Count |
|---|---:|
| Application tables | 19 |
| Prisma migration table | 1 |
| Application primary keys | 19 |
| Foreign key constraints | 49 |
| CHECK constraints | 36 |
| Application indexes | 93 |

## 11. Development Seed Data

### 11.1 Enable Seed Execution

Seed execution is disabled by default.

For local development only, configure `.env`:

```dotenv
NODE_ENV=development
ALLOW_DATABASE_SEED=true
SEED_PASSWORD=REPLACE_WITH_PASSWORD
```

The seed password must contain at least
12 characters.

The seed implementation validates the
environment and database identity before
creating records.

### 11.2 Execute the Seed

From the backend directory:

```powershell
npm run typecheck:seed

npm run db:seed
```

The seed creates synthetic development data
for two independent organizations.

| Entity | Records |
|---|---:|
| Users | 9 |
| Organizations | 2 |
| Memberships | 8 |
| Invitations | 2 |
| Teams | 4 |
| Team members | 8 |
| Projects | 4 |
| Project members | 8 |
| Milestones | 8 |
| Tasks | 16 |
| Comments | 8 |
| Activity events | 16 |
| Audit events | 4 |
| Workflow rules | 4 |
| Notifications | 4 |
| Total | 105 |

Attachments, refresh tokens, outbox events
and idempotency records are initially empty.

Repeated seed execution was verified to
preserve the expected record counts.

Existing seeded records are not automatically
reset or updated on every seed execution.

### 11.3 Disable Seed Execution

After successful seed execution, restore:

```dotenv
ALLOW_DATABASE_SEED=false
SEED_PASSWORD=
```

Never execute development seed scripts
against production databases.

## 12. Inspect the Development Database

From the backend directory:

```powershell
npm run db:studio
```

Prisma Studio provides a local interface
for inspecting database records.

It must not be exposed publicly.

Alternatively, from the repository root:

```powershell
docker compose exec postgres psql -U worksphere_user -d worksphere
```

Useful PostgreSQL commands:

```sql
\dt

SELECT current_database();

SELECT COUNT(*) FROM users;

SELECT COUNT(*) FROM organizations;

SELECT COUNT(*) FROM projects;

SELECT COUNT(*) FROM tasks;
```

Exit PostgreSQL:

```sql
\q
```

## 13. Start the Test Database

From the repository root:

```powershell
docker compose -f compose.test.yaml up -d postgres-test
```

Verify container health:

```powershell
docker compose -f compose.test.yaml ps
```

Verify the test database identity:

```powershell
docker compose -f compose.test.yaml exec -T postgres-test psql -U worksphere_test_user -d worksphere_test -c "SELECT current_database(), current_user;"
```

Expected database:

```text
worksphere_test
```

Expected user:

```text
worksphere_test_user
```

## 14. Apply Test Database Migrations

From the backend directory:

```powershell
npm run db:test:validate

npm run db:test:migrate

npm run db:test:status
```

The test migration command applies committed
migrations using the isolated test configuration.

Development seed data must not be inserted
into the test database.

Integration tests create their own temporary
fixtures.

## 15. Execute Automated Tests

From the backend directory:

### 15.1 Type Checking

```powershell
npm run typecheck

npm run typecheck:test
```

### 15.2 Backend Unit and API Tests

```powershell
npm test
```

### 15.3 Backend Coverage

```powershell
npm run test:coverage
```

The generated coverage report is available at:

```text
backend/coverage/index.html
```

### 15.4 PostgreSQL Integration Tests

```powershell
npm run test:integration
```

### 15.5 Backend Production Build

```powershell
npm run build
```

Verified results as of 29 November 2026:

| Verification | Result |
|---|---|
| Backend type checking | Passed |
| Test type checking | Passed |
| Backend unit and API tests | 210 passed |
| PostgreSQL integration tests | 163 passed |
| Backend build | Passed |
| Statement coverage | 100% |
| Branch coverage | 100% |
| Function coverage | 100% |
| Line coverage | 100% |

Coverage applies to the currently configured
backend source files.

Generated Prisma code and integration tests
are excluded from the unit coverage scope.

## 16. Database Health Verification

Start the backend from the backend directory:

```powershell
npm run dev
```

Open a separate PowerShell terminal.

Verify application liveness:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
```

Verify database readiness:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health/ready
```

Expected healthy response:

- HTTP status: 200.
- Application status: ready.
- Database status: healthy.

When the database is unavailable:

- The application liveness endpoint can remain healthy.
- The readiness endpoint returns HTTP 503.
- The database check reports unavailable.

Readiness should recover when database connectivity
is restored, provided the application remains running.

## 17. Database Connection and Timeout Configuration

| Configuration | Default Value |
|---|---:|
| Maximum pool size | 10 |
| Connection timeout | 5000 ms |
| Idle timeout | 30000 ms |
| Statement timeout | 5000 ms |
| Lock timeout | 2000 ms |

The lock timeout must be lower than the
statement timeout.

Database settings are validated during
application startup.

To verify the configured statement timeout:

```powershell
npm run db:verify-timeouts
```

Run the dedicated timeout integration tests:

```powershell
npm run test:integration -- tests/integration/database-timeout.test.ts
```

Verified database timeout behaviour includes:

- Statement cancellation.
- Lock acquisition timeout.
- Transaction lock release.
- Database recovery after timeout failures.

Automatic transaction retries are not
implemented by the database connection layer.

## 18. Database Persistence and Shutdown

Stop the development database:

```powershell
docker compose stop postgres
```

Restart the development database:

```powershell
docker compose start postgres
```

Stop the test database:

```powershell
docker compose -f compose.test.yaml stop postgres-test
```

Remove development containers while preserving
named database volumes:

```powershell
docker compose down
```

Remove test containers while preserving
named database volumes:

```powershell
docker compose -f compose.test.yaml down
```

Do not use `docker compose down -v` unless
intentional database volume deletion is required.

Persistent Docker volumes are not a substitute
for database backups.

## 19. Troubleshooting

### 19.1 Docker Engine Is Unavailable

Start Docker Desktop and verify:

```powershell
docker info
```

### 19.2 Database Container Is Unhealthy

Inspect the development database logs:

```powershell
docker compose logs --tail 100 postgres
```

Inspect the test database logs:

```powershell
docker compose -f compose.test.yaml logs --tail 100 postgres-test
```

### 19.3 Database Port Is Already in Use

Check the configured ports:

```powershell
Get-NetTCPConnection -LocalPort 5433 -ErrorAction SilentlyContinue

Get-NetTCPConnection -LocalPort 5434 -ErrorAction SilentlyContinue
```

Development and test databases must not
use the same host port.

Do not terminate unrelated processes
without identifying them.

### 19.4 Database Authentication Failure

Verify:

- PostgreSQL database name.
- PostgreSQL username.
- PostgreSQL password.
- DATABASE_URL configuration.
- Database host and port.
- Existing database volume configuration.

Changing POSTGRES_PASSWORD in an environment
file does not automatically change the password
of an already initialized PostgreSQL database.

### 19.5 Prisma Client Is Missing

From the backend directory:

```powershell
npm ci

npm run db:generate
```

### 19.6 Migration Status Is Not Up to Date

Verify the target database identity before
applying migrations.

Development:

```powershell
npm run db:status
```

Testing:

```powershell
npm run db:test:status
```

Review pending migrations before applying them.

Do not reset the database to resolve a migration
problem without investigating the cause.

### 19.7 Integration Tests Reject Database Configuration

Verify that `.env.test` contains the expected
test database identity.

The integration test safety guards intentionally
reject unexpected database names, hosts, ports
and users.

Do not bypass the safety guards.

### 19.8 Database Timeout Errors

Inspect database availability, query execution
time and transaction lock contention.

Review the configured statement and lock timeouts.

Do not increase timeout values without identifying
the underlying cause.

## 20. Security Precautions

- Never commit .env or .env.test files.
- Commit only environment configuration templates.
- Never expose local PostgreSQL ports publicly.
- Never reuse disposable test credentials in production.
- Never enable development seed execution in production.
- Never expose Prisma Studio publicly.
- Never log database connection credentials.
- Never expose internal database errors to API consumers.
- Review all migration SQL before deployment.
- Keep dependencies updated and review security advisories.
- Enforce tenant-aware queries in application services.
- Implement resource-level authorization independently
  of database foreign key constraints.

Verify environment file protection from
the repository root:

```powershell
git check-ignore .env .env.test

git ls-files .env .env.test
```

The first command should identify both files.

The second command should return no tracked
environment files.

## 21. Known Limitations

The current database infrastructure is intended
for local development and integration testing.

The following capabilities remain pending:

- Restricted production database runtime roles.
- Separate production migration credentials.
- Production database TLS configuration.
- Automated backup scheduling.
- Backup and restore verification.
- Production monitoring and alerting.
- Production performance benchmarking.
- Production connection pool sizing.
- High availability and disaster recovery.
- API-level idempotency execution.
- Production optimistic concurrency services.
- Automatic transaction retries.
- Transactional outbox publishing.
- Background job processing and recovery.
- Production authentication and authorization.

Database-level tenant isolation does not replace
application-level authorization.

The documented setup has been verified through
incremental local development and testing on Windows.

A complete clean-clone setup on an independent
machine and Linux environment remains to be verified.

## 22. Related Documentation

- [Database Design](database-design.md)
- [Database Entity Relationship Diagram](database-erd.md)
- [Frontend Testing](frontend-testing.md)

The Prisma schema and committed migration files
remain the authoritative physical database definition.
