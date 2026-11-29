# WorkSphere Backend

## 1. Overview

WorkSphere Backend is the core REST API foundation for the WorkSphere Multi-Tenant Project Management and Workflow Automation Platform.

The current implementation provides a modular Express.js architecture, environment validation, centralized error handling, request validation, security middleware, versioned API routing, health monitoring, and graceful server shutdown.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Node.js | JavaScript runtime |
| Express.js | REST API framework |
| TypeScript | Static typing and type safety |
| Zod | Environment and request validation |
| Helmet | HTTP security headers |
| CORS | Cross-origin resource sharing |
| Dotenv | Environment configuration |
| TSX | Development server |
| Vitest | Automated testing |
| Supertest | HTTP API integration testing |
| V8 | Code coverage reporting |

## 3. Prerequisites

- Node.js v22.19.0 (verified version)
- npm v11.5.2 (verified version)
- Git

## 4. Installation

Navigate to the backend directory:

```bash
cd backend
```

Install dependencies using the committed lockfile:

```bash
npm ci --include=optional
```

## 5. Environment Configuration

Create a `.env` file in the project root using `.env.example` as a reference.

```env
NODE_ENV=development
PORT=5000
CORS_ORIGIN=http://localhost:3000
```

| Variable | Description | Default |
|---|---|---|
| NODE_ENV | Application environment | development |
| PORT | HTTP server port | 5000 |
| CORS_ORIGIN | Allowed frontend origin | http://localhost:3000 |

Environment variables are validated during application initialization.

Do not commit environment secrets to version control.

## 6. Project Structure

```text
backend/
├── src/
│   ├── config/
│   │   └── env.ts
│   ├── errors/
│   │   └── AppError.ts
│   ├── middlewares/
│   │   ├── error.middleware.ts
│   │   ├── notFound.middleware.ts
│   │   └── validate.middleware.ts
│   ├── modules/
│   │   └── health/
│   │       ├── health.controller.ts
│   │       └── health.routes.ts
│   ├── routes/
│   │   └── index.ts
│   ├── app.ts
│   └── server.ts
├── tests/
│   ├── api.test.ts
│   ├── env.test.ts
│   ├── error.test.ts
│   ├── error-middleware.test.ts
│   ├── security.test.ts
│   ├── server.test.ts
│   └── validation.test.ts
├── package.json
├── package-lock.json
├── tsconfig.json
├── tsconfig.test.json
├── vitest.config.mts
└── README.md
```

## 7. Available Commands

| Command | Description |
|---|---|
| npm run dev | Start development server |
| npm run build | Compile TypeScript source |
| npm start | Run compiled application |
| npm run typecheck | Check production source types |
| npm run typecheck:test | Check source and test types |
| npm run test | Execute automated tests |
| npm run test:watch | Run tests in watch mode |
| npm run test:coverage | Generate coverage reports |
| npm audit | Audit dependency vulnerabilities |

## 8. Running the Application

### Development

```bash
npm run dev
```

### Compiled Application

```bash
npm run build
npm start
```

Default server URL:

```text
http://localhost:5000
```

## 9. API Endpoints

Base URL:

```text
http://localhost:5000/api/v1
```

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/v1 | API welcome and version information |
| GET | /api/v1/health | Application health information |

### API Root Response

```json
{
  "success": true,
  "message": "Welcome to WorkSphere API",
  "version": "v1"
}
```

### Health Endpoint

The health endpoint returns application status, service name, environment, timestamp, and process uptime.

It currently represents application liveness rather than database or external service readiness.

## 10. Error Handling

The application uses a centralized error-handling middleware and a reusable AppError class.

Supported error scenarios include:

- Unknown API routes
- Invalid JSON request bodies
- Oversized request bodies
- Request validation failures
- Unexpected application errors

Example error response:

```json
{
  "success": false,
  "error": {
    "code": "ROUTE_NOT_FOUND",
    "message": "Route GET /api/v1/unknown not found"
  }
}
```

Unexpected application errors return a generic client-facing message without exposing internal stack traces.

## 11. Security Foundation

The current security implementation includes:

- Helmet security headers
- Configurable CORS origin
- Disabled X-Powered-By header
- Request body size limits
- Environment validation
- Schema-based request validation
- Centralized error responses

Authentication, authorization, tenant isolation, and rate limiting are not yet implemented.

CORS configuration does not replace server-side authorization.

## 12. Graceful Shutdown

The HTTP server handles SIGINT and SIGTERM signals.

The shutdown implementation includes:

- Prevention of duplicate shutdown attempts
- HTTP server closure
- A 10-second shutdown timeout
- Shutdown error handling
- Process exit handling

Actual SIGINT handling, HTTP server closure, and port release have been verified on Windows.

Direct Node.js exit-code verification remains outstanding.

## 13. Automated Testing

The backend uses Vitest and Supertest for unit and API integration testing.

### Test Results

Verified on 29 November 2026:

| Test Suite | Passed Tests |
|---|---:|
| API integration | 6 |
| Error handling | 7 |
| Request validation | 13 |
| Security and CORS | 9 |
| Environment configuration | 10 |
| Error middleware edge cases | 1 |
| Server lifecycle | 11 |
| Total | 57 |

All seven test files passed successfully.

### Code Coverage

| Metric | Coverage |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

Coverage applies to the ten currently implemented backend source files.

Server lifecycle unit tests use mocked HTTP server operations, process termination, and timers.

Generate the coverage report:

```bash
npm run test:coverage
```

HTML coverage report:

```text
coverage/index.html
```

## 14. Build and Dependency Verification

The following checks have been completed successfully on Windows:

- Clean dependency installation using npm ci
- Native dependency loading
- Production source typechecking
- Test source typechecking
- All 57 automated tests
- Code coverage generation
- TypeScript compilation
- Compiled API execution
- HTTP server shutdown and port release
- Dependency security audit with zero reported vulnerabilities

Generated build files, coverage reports, environment secrets, and node_modules are excluded from Git.

## 15. Architectural Decisions

- Modular architecture supports separation of application responsibilities.
- Express application initialization is separated from HTTP server initialization to improve testability.
- API versioning allows future API evolution.
- Zod provides reusable schema-based validation.
- Separate TypeScript configurations support production compilation and test typechecking.
- Package-lock.json supports reproducible dependency installation.
- Centralized middleware provides consistent error responses.

## 16. Current Limitations and Future Work

The current implementation is the backend foundation, not the complete WorkSphere platform.

Remaining implementation includes:

- PostgreSQL database integration
- Database schema and migrations
- Authentication and authorization
- Multi-tenant resource isolation
- Organization and team management
- Project and task management
- Comments and attachments
- Activity history and audit logging
- Workflow automation
- Background job processing
- Real-time notifications
- Analytics service integration
- OpenAPI documentation
- Docker and Linux compatibility verification
- CI/CD and cloud deployment

The current 100% code coverage does not imply complete platform functionality or the absence of software defects.