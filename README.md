
# WorkSphere

Multi-Tenant Project Management and Workflow Automation Platform

## 1. Project Overview

WorkSphere is a multi-tenant project management and
workflow automation platform designed to support
organizations, teams, projects, tasks, collaboration,
business process automation and analytics.

The platform aims to provide a centralized environment
for managing project delivery, team responsibilities,
operational workflows and business activity history.

The project is being developed incrementally using
a modular architecture with automated testing,
database integrity controls and reproducible
development infrastructure.

## 2. Project Objectives

- Support multiple independent organizations.
- Maintain tenant-level data isolation.
- Provide role-based and resource-level access control.
- Manage teams and organization memberships.
- Manage projects, milestones, tasks and subtasks.
- Support comments and file attachments.
- Preserve business activity and audit history.
- Automate business workflows.
- Support notifications and background processing.
- Provide project and team analytics.
- Prevent conflicting concurrent updates.
- Prevent duplicate request and event processing.
- Support reliable deployment and operational monitoring.

## 3. User Roles

| Role | Intended Responsibility |
|---|---|
| Platform Administrator | Platform administration |
| Organization Owner | Organization management |
| Project Manager | Project planning and management |
| Team Member | Task execution and collaboration |
| Auditor | Authorized audit and activity review |

Organization-level roles are represented through
membership records.

Authentication and authorization services are implemented and tested locally. Production deployment verification remains pending.

## 4. Technology Stack

### 4.1 Frontend

| Technology | Purpose |
|---|---|
| Next.js | Frontend application framework |
| React | User interface development |
| TypeScript | Type-safe frontend development |
| Tailwind CSS | Responsive styling |
| TanStack Query | Server state management |
| Redux Toolkit | Application state management |
| React Hook Form | Form state management |
| Zod | Schema-based validation |
| Lucide React | Interface icons |

### 4.2 Backend

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express | REST API framework |
| TypeScript | Type-safe backend development |
| Zod | Environment and input validation |
| Helmet | HTTP security headers |
| CORS | Cross-origin request configuration |
| Prisma ORM | Database access and migrations |
| PostgreSQL Driver Adapter | Prisma database connectivity |
| Argon2 | Development seed password hashing |

### 4.3 Database

| Technology | Purpose |
|---|---|
| PostgreSQL 16 | Primary relational database |
| Prisma ORM 7.10.1 | Schema management and database access |
| PostgreSQL Driver | Database connectivity |
| Docker Compose | Local database infrastructure |

### 4.4 Testing

| Technology | Purpose |
|---|---|
| Vitest | Automated test execution |
| React Testing Library | Frontend component testing |
| Supertest | Backend HTTP API testing |
| PostgreSQL | Real database integration testing |
| V8 Coverage | Test coverage reporting |

### 4.5 Planned Technologies

The following technologies and capabilities are
planned for subsequent implementation stages:

- Python analytics processing.
- FastAPI analytics service.
- Redis-backed background job processing.
- Real-time application updates.
- External email integration.
- Object storage integration.
- Calendar or webhook integration.
- OpenAPI documentation.
- Playwright end-to-end testing.
- GitHub Actions CI/CD.
- Cloud deployment and monitoring.

## 5. System Architecture

The project follows a modular architecture.

```mermaid
flowchart TD
    U[Users] --> F[Next.js Frontend]
    F -.-> B[Express REST API]
    B --> P[(PostgreSQL)]
    B -.-> A[FastAPI Analytics Service]
    B -.-> R[(Redis Job Queue)]
    R -.-> W[Background Workers]
    W -.-> P
    W -.-> E[External Integrations]
```

Solid connections represent currently implemented
foundation-level connections or user interface access.

Dashed connections represent planned or incomplete
application integrations.

The frontend authentication form is connected to the implemented backend authentication API. Production deployment verification remains pending.

PostgreSQL is the authoritative system of record.

The planned analytics service will provide independent
analytics processing without maintaining conflicting
authoritative business records.

## 6. Repository Structure

```text
WorkSphere/
├── frontend/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── seed.ts
│   │   └── migrations/
│   ├── scripts/
│   ├── src/
│   │   ├── config/
│   │   ├── errors/
│   │   ├── middlewares/
│   │   ├── modules/
│   │   └── generated/
│   └── tests/
│       └── integration/
├── analytics-service/
├── workers/
├── database/
├── tests/
├── docs/
│   ├── database-design.md
│   ├── database-erd.md
│   ├── database-setup.md
│   ├── database-testing.md
│   ├── concurrency-idempotency.md
│   └── frontend-testing.md
├── compose.yaml
├── compose.test.yaml
├── .env.example
├── .env.test.example
├── .gitignore
└── README.md
```

The generated Prisma client is created locally
and excluded from version control.

Some directories are reserved for subsequent
implementation stages.

## 7. Current Implementation Status

### 7.1 Frontend Foundation

Implemented:

- Next.js App Router configuration.
- TypeScript configuration.
- Tailwind CSS styling.
- Application state management.
- Server state management configuration.
- Reusable form components.
- Login form validation.
- Role-specific layout foundations.
- Frontend component tests.

Role-specific layouts are integrated with authentication.
Frontend route guards validate authentication and role access.
Backend authorization remains the authoritative security boundary.

### 7.2 Backend Foundation

Implemented:

- Express application configuration.
- Versioned API foundation.
- Centralized environment validation.
- Security middleware.
- CORS configuration.
- Request body size limits.
- Centralized application error handling.
- Database error mapping.
- Application liveness endpoint.
- Database readiness endpoint.
- Graceful application shutdown.
- Backend unit and API tests.

Business API modules remain under development.

### 7.3 Database Foundation

Implemented:

- PostgreSQL 16 infrastructure.
- Prisma ORM integration.
- Normalized relational database schema.
- Tenant-aware composite foreign keys.
- Primary and foreign key constraints.
- Unique and CHECK constraints.
- Database indexes.
- Initial database migration.
- Development seed data.
- Isolated test database.
- Database connection pooling.
- Database timeout configuration.
- Database health verification.
- Transaction integration tests.
- Tenant isolation integration tests.
- Concurrent update integration tests.
- Idempotency and deduplication tests.
- Database error mapping tests.

## 8. Database Design

The database contains 19 application entities.

| No. | Entity |
|---:|---|
| 1 | User |
| 2 | Organization |
| 3 | Membership |
| 4 | Invitation |
| 5 | Team |
| 6 | TeamMember |
| 7 | Project |
| 8 | Milestone |
| 9 | Task |
| 10 | Comment |
| 11 | Attachment |
| 12 | ActivityEvent |
| 13 | AuditEvent |
| 14 | RefreshToken |
| 15 | ProjectMember |
| 16 | WorkflowRule |
| 17 | Notification |
| 18 | OutboxEvent |
| 19 | IdempotencyRecord |

Verified database structure:

| Database object | Count |
|---|---:|
| Application tables | 19 |
| Prisma enums | 13 |
| Application primary keys | 19 |
| Foreign keys | 49 |
| CHECK constraints | 36 |
| Application indexes | 93 |

Initial migration:

`20261129113245_initial_schema`

The migration has been successfully applied to
both development and testing databases.

Detailed database design:

- [Database Design](docs/database-design.md)
- [Entity Relationship Diagram](docs/database-erd.md)

## 9. Prerequisites

The following versions were used during local
development and verification:

| Tool | Version |
|---|---|
| Node.js | 22.19.0 |
| npm | 11.5.2 |
| Docker | 28.3.0 |
| Docker Compose | 2.38.1 |
| Git | 2.45.1 |
| PostgreSQL | 16 |

Docker Desktop must be running before starting
the local database containers.

The commands in this README use PowerShell.

## 10. Local Development Setup

### 10.1 Environment Configuration

From the repository root:

```powershell
if (-not (Test-Path .env)) {
    Copy-Item .env.example .env
}

if (-not (Test-Path .env.test)) {
    Copy-Item .env.test.example .env.test
}
```

Review the development database credentials
and DATABASE_URL in .env before continuing.

Do not commit environment files containing
credentials.

### 10.2 Start PostgreSQL

```powershell
docker compose up -d postgres

docker compose ps
```

Wait until the database container is healthy.

### 10.3 Install Backend Dependencies

```powershell
cd backend

npm ci
```

### 10.4 Generate Prisma Client

```powershell
npm run db:generate
```

### 10.5 Apply Database Migrations

```powershell
npx prisma migrate deploy --config prisma7.config.ts

npm run db:status
```

### 10.6 Optional Development Seed

Development seed execution is disabled by default.

For local development only, configure:

```dotenv
ALLOW_DATABASE_SEED=true
SEED_PASSWORD=REPLACE_WITH_LOCAL_PASSWORD
```

The seed password must contain at least
12 characters.

Execute:

```powershell
npm run typecheck:seed

npm run db:seed
```

After seeding, restore:

```dotenv
ALLOW_DATABASE_SEED=false
SEED_PASSWORD=
```

The development seed creates 105 synthetic records
across two independent organizations.

### 10.7 Start Backend

From the backend directory:

```powershell
npm run dev
```

Backend URL:

http://localhost:5000

### 10.8 Start Frontend

Open a separate terminal at the repository root:

```powershell
cd frontend

npm ci

npm run dev
```

Frontend URL:

http://localhost:3000

The frontend and backend foundations can be
started locally.

Complete authenticated frontend-to-backend business
workflows remain under development.

## 11. Local Service Configuration

| Service | Address |
|---|---|
| Frontend | localhost:3000 |
| Backend | localhost:5000 |
| Development PostgreSQL | 127.0.0.1:5433 |
| Test PostgreSQL | 127.0.0.1:5434 |

Development and test databases use separate
containers, credentials, ports and volumes.

## 12. Available API Endpoints

The following infrastructure endpoints are
currently implemented:

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/v1/health | Application liveness |
| GET | /api/v1/health/ready | Database readiness |

Verify application liveness:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
```

Verify database readiness:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health/ready
```

The readiness endpoint returns HTTP 503 when
database connectivity is unavailable.

Organization, project and task
business endpoints remain under development.

## 13. Automated Testing

### 13.1 Frontend Tests

From the frontend directory:

```powershell
npm test
```

### 13.2 Backend Unit and API Tests

From the backend directory:

```powershell
npm test
```

### 13.3 Backend Type Checking

```powershell
npm run typecheck

npm run typecheck:test

npm run typecheck:seed
```

### 13.4 PostgreSQL Integration Tests

From the repository root:

```powershell
docker compose -f compose.test.yaml up -d postgres-test

docker compose -f compose.test.yaml ps
```

Wait until the test database is healthy.

From the backend directory:

```powershell
npm run db:generate

npm run db:test:validate

npm run db:test:migrate

npm run db:test:status

npm run test:integration
```

The integration tests validate the isolated
test database identity before execution.

### 13.5 Backend Test Coverage

```powershell
npm run test:coverage
```

Coverage report:

`backend/coverage/index.html`

### 13.6 Production Builds

Frontend:

```powershell
cd frontend

npm run build
```

Backend, from the repository root:

```powershell
cd backend

npm run build
```

These commands create application builds.

Production deployment infrastructure remains
under development.

## 14. Verified Testing Results

Latest regression verification: 1-2 December 2026.

| Test category | Test files | Passed |
|---|---:|---:|
| Frontend tests | 22 | 320 |
| Backend unit and API tests | 40 | 1230 |
| PostgreSQL integration tests | 28 | 513 |
| Total | 90 | 2063 |

### 14.1 Historical Database Foundation Test Inventory

| Test category | Passed |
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

### 14.2 Historical Backend Foundation Coverage

| Metric | Coverage |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

Coverage applies to the currently configured
backend source files and excludes generated
Prisma code and database integration tests.

These results do not represent complete
application coverage.

### 14.3 Additional Verification

- Backend TypeScript type checking passed.
- Backend test type checking passed.
- Backend production build passed.
- Frontend production build passed during
  frontend foundation verification.
- Development Prisma schema validation passed.
- Test Prisma schema validation passed.
- Development migration status was up to date.
- Test migration status was up to date.
- Backend dependency audit reported zero
  known vulnerabilities at verification time.
- All 19 test application tables were empty
  after the final integration test execution.
- Development seed record counts remained unchanged.

## 15. Concurrency and Idempotency

The database foundation supports:

- Optimistic task version control.
- Conditional task updates.
- Transaction atomicity.
- Activity history preservation.
- Transactional outbox persistence.
- Duplicate event prevention.
- Notification record deduplication.
- Tenant-scoped idempotency keys.
- Database timeout recovery.

Real PostgreSQL integration tests verify
these database-level mechanisms.

The tested concurrent task update operation
currently exists within the integration test suite.

Production task services, HTTP-level idempotency,
automatic retries and background job processing
remain pending.

Detailed evidence:

[Concurrency and Idempotency Evidence](docs/concurrency-idempotency.md)

## 16. Security Considerations

Implemented foundation-level security controls:

- Environment configuration validation.
- HTTP security headers.
- CORS configuration.
- Request body size limits.
- Sanitized application error responses.
- Tenant-aware database relationships.
- Development and test database separation.
- Database seed execution guards.
- Environment credential file exclusion.
- Local database port binding.

The database schema includes support for
authentication session persistence.

Authentication, token rotation, authorization and resource-level permission enforcement are implemented and tested locally.

Database foreign key constraints do not replace
application-level access control.

## 17. Documentation

| Document | Purpose |
|---|---|
| [Database Design](docs/database-design.md) | Entity design, constraints and implementation status |
| [Database ERD](docs/database-erd.md) | Entity relationships and cardinality |
| [Database Setup](docs/database-setup.md) | Environment, migrations and database setup |
| [Database Testing](docs/database-testing.md) | Testing strategy and verified results |
| [Concurrency and Idempotency](docs/concurrency-idempotency.md) | Transaction and concurrency evidence |
| [Frontend Testing](docs/frontend-testing.md) | Frontend testing documentation |

## 18. Implementation Roadmap

| Module | Current Status |
|---|---|
| Frontend foundation | Implemented and tested |
| Backend API foundation | Implemented and tested |
| PostgreSQL database foundation | Implemented and tested |
| Authentication and authorization | Implemented and tested locally |
| Organization and membership services | Membership retrieval implemented; remaining business operations pending |
| Project and task services | Pending |
| Python analytics processing | Pending |
| FastAPI analytics service | Pending |
| Real-time updates | Pending |
| Background job processing | Pending |
| Workflow automation | Pending |
| External integrations | Pending |
| Complete application containerization | Pending |
| CI/CD automation | Pending |
| End-to-end testing | Pending |
| API documentation | Pending |
| Cloud deployment | Pending |
| Production operational monitoring | Pending |

Foundation-level implementation does not indicate
completion of the corresponding full assessment.

## 19. Known Limitations

WorkSphere is currently under active development.

The following capabilities are not yet complete:

- Production authentication infrastructure verification.
- Complete protected business dashboards.
- Complete REST business API modules.
- Production optimistic concurrency services.
- API-level idempotency and response replay.
- Transactional outbox publishing.
- Background job retry and recovery mechanisms.
- External notification delivery.
- Analytics processing.
- External service integrations.
- Complete application Docker infrastructure.
- CI/CD pipelines.
- Production database access restrictions.
- Backup and restore verification.
- Production monitoring and alerting.
- Production deployment.
- Complete end-to-end testing.

The current implementation has been verified
incrementally in a Windows development environment.

Independent clean-clone setup and Linux verification
remain pending.

## 20. Development Workflow

- Keep business modules independently organized.
- Use meaningful Git commits.
- Review changes before committing.
- Keep database migrations version-controlled.
- Never modify previously applied migrations.
- Validate environment configuration.
- Run relevant automated tests before committing.
- Keep development and testing databases isolated.
- Update documentation after implementation changes.
- Never commit credentials or generated build files.

Feature branch workflows, pull request policies,
branch protection and automated CI checks remain
subject to subsequent implementation stages.

## 21. Project Status

Current milestone:

Frontend foundation, backend foundation, PostgreSQL database foundation, authentication and authorization.

The project currently includes 2063 verified
automated tests across frontend, backend and
database integration testing.

WorkSphere remains under active development
and is not yet production-ready.

## 22. Authentication and Authorization Milestone

Assessment 04 introduces integrated authentication
and authorization across the backend and frontend.

### Implemented Capabilities

- Argon2id password hashing.
- Short-lived JWT access tokens.
- Refresh-token rotation and reuse detection.
- Persistent authentication sessions.
- Current-session logout and logout-all.
- Server-side session revocation checks.
- Role-based permissions.
- Tenant membership authorization.
- Project and task resource authorization.
- Protected role-specific frontend layouts.
- Workspace selection.
- Session restoration.
- Frontend session identity protection.

### Authentication API

| Method | Endpoint |
|---|---|
| POST | /api/v1/auth/login |
| POST | /api/v1/auth/refresh |
| POST | /api/v1/auth/logout |
| POST | /api/v1/auth/logout-all |
| GET | /api/v1/auth/memberships |

### Local Authentication Setup

Configure the root environment file using .env.example.

Required authentication configuration includes the
JWT signing secret, issuer, audience and token lifetime.

Use a cryptographically secure local JWT secret.

Generate a 32-byte hexadecimal secret using:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Store the generated value privately in JWT_ACCESS_SECRET.

Do not commit the generated secret.

Configure the frontend API base URL using the frontend
environment configuration.

Start PostgreSQL, backend and frontend using the local
development instructions.

Open:

    http://localhost:3000/login

### Development Accounts

| Role | Email |
|---|---|
| Platform Administrator | admin@worksphere.example |
| Organization Owner | owner@seed-alpha.example |
| Project Manager | manager@seed-alpha.example |
| Team Member | member@seed-alpha.example |
| Auditor | auditor@seed-alpha.example |

Use the password configured during local database seeding.

Changing the seed environment password does not
automatically update existing user password hashes.

### Verification Summary

| Category | Passed |
|---|---:|
| Backend unit and API tests | 1230 |
| PostgreSQL integration tests | 513 |
| Frontend tests | 320 |
| Total automated tests | 2063 |

Manual browser verification: 13 of 13 reported checks
passed before the final session identity hardening.

Post-hardening browser verification remains pending.

### Authentication Documentation

- [Authentication](docs/authentication.md)
- [Authorization](docs/authorization.md)
- [Authentication Security](docs/auth-security.md)
- [Authentication Testing](docs/auth-testing.md)
- [Frontend Testing](docs/frontend-testing.md)

### Implementation Boundaries

Authentication and authorization foundations are
implemented and tested locally.

Complete business REST APIs, production transaction
authorization, automated end-to-end testing, distributed
rate limiting and production deployment remain pending.

WorkSphere is not yet production-ready.
