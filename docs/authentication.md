# WorkSphere Authentication

## 1. Overview

WorkSphere implements authentication using short-lived
JWT access tokens, rotating refresh tokens, persistent
authentication sessions, and server-side session revocation.

Authentication is implemented in the Express backend and
integrated with the Next.js frontend.

## 2. Technology Stack

- Node.js and Express
- TypeScript
- PostgreSQL
- Prisma ORM
- Argon2id password hashing
- JWT access tokens
- Zod validation
- HTTP-only refresh-token cookies
- Redux Toolkit
- TanStack Query

## 3. Module Architecture

```mermaid
flowchart TD
    A[Next.js Frontend] --> B[Authentication Routes]
    B --> C[Authentication Middleware]
    C --> D[Authentication Controllers]
    D --> E[Authentication Services]
    E --> F[Authentication Repositories]
    F --> G[(PostgreSQL)]
    E --> H[Password and Token Utilities]
```

Backend module:

    backend/src/modules/auth/

Responsibilities:

| Layer | Responsibility |
|---|---|
| Routes | Authentication endpoint registration |
| Controllers | HTTP request and response handling |
| Services | Authentication business logic |
| Repositories | User and session persistence |
| Middleware | Authentication and request security |
| Utilities | Passwords, JWTs, cookies and transactions |
| Validations | Authentication input validation |
| Types | Authentication contracts |

## 4. Password Security

Passwords are hashed using Argon2id.

Configured parameters:

| Parameter | Value |
|---|---|
| Memory cost | 19456 KiB |
| Time cost | 2 |
| Parallelism | 1 |
| Hash length | 32 bytes |

Plaintext passwords are not stored in the database.

Invalid credentials return generic authentication errors
to reduce account enumeration risk.

Unknown-user credential verification uses a dummy password
hash to reduce observable timing differences.

## 5. Access Tokens

Access tokens use signed JWTs.

| Property | Configuration |
|---|---|
| Algorithm | HS256 |
| Default lifetime | 900 seconds |
| Subject | User identifier |
| Session identifier | Refresh-token family identifier |
| Token identifier | Unique JWT identifier |
| Issuer | Environment configuration |
| Audience | Environment configuration |

Access tokens are validated for signature, issuer,
audience, expiration and required claims.

The authentication middleware also verifies that the
associated database session and user remain active.

Access tokens are held in frontend application memory
rather than persistent browser storage.

## 6. Refresh Tokens

Refresh tokens are generated using cryptographically
secure random bytes.

- Random token size: 32 bytes.
- Token representation: hexadecimal.
- Database representation: SHA-256 token hash.
- Default session lifetime: seven days.
- Session expiration uses an absolute lifetime.

Raw refresh tokens are not stored in the database.

The browser receives refresh tokens through HTTP-only
cookies.

Cookie configuration:

- HttpOnly enabled.
- Secure enabled in production.
- SameSite Strict.
- Path restricted to /api/v1/auth.

## 7. Login Flow

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant A as Authentication API
    participant D as PostgreSQL

    U->>F: Enter credentials
    F->>A: POST /auth/login
    A->>D: Retrieve user
    A->>A: Verify password
    A->>D: Create authentication session
    A-->>F: Access token and user information
    Note over A,F: Refresh token delivered through cookie
    F->>F: Store access token in memory
    F->>A: Retrieve active memberships
    F-->>U: Display authorized workspace
```

## 8. Refresh Token Rotation

Refresh operations validate the current refresh token,
user status, session state and expiration.

A successful refresh:

1. Validates the existing token.
2. Acquires the appropriate user-level transaction lock.
3. Rechecks the current session state.
4. Creates a replacement refresh token.
5. Marks the previous token as replaced.
6. Issues a new access token.
7. Preserves the session family identifier.
8. Returns the replacement refresh-token cookie.

Refresh operations are transactional.

Reuse of an already rotated token triggers session-family
revocation according to the implemented reuse policy.

## 9. Logout and Revocation

Current-session logout revokes the current session family.

Logout-all revokes the user's authentication sessions.

Revoked sessions cannot continue accessing protected
backend resources using previously issued access tokens.

## 10. Authentication Endpoints

Base URL:

    http://localhost:5000/api/v1

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /auth/login | Authenticate user |
| POST | /auth/refresh | Rotate refresh token |
| POST | /auth/logout | Revoke current session |
| POST | /auth/logout-all | Revoke user sessions |
| GET | /auth/memberships | Retrieve active memberships |

Example login request:

```json
{
  "email": "member@seed-alpha.example",
  "password": "YOUR_LOCAL_SEED_PASSWORD"
}
```

Successful authentication returns user information,
session identifier, access token, token type and expiry.

The raw refresh token is not included in the JSON response.

Protected API requests use:

    Authorization: Bearer ACCESS_TOKEN

## 11. Frontend Integration

Frontend authentication responsibilities include:

- Login form validation and submission.
- Authentication state management.
- Session restoration.
- Access-token refresh.
- Workspace selection.
- Role-specific route protection.
- Current-session logout.
- Logout-all service support.
- Authentication failure handling.

Authentication operations are serialized per application
store.

Browser Web Locks are used when available to coordinate
authentication operations between tabs.

Authenticated requests are bound to the original user
and session identifiers.

Responses belonging to a previous local authentication
session are rejected.

Business mutations are not automatically replayed after
authentication refresh.

## 12. Development Accounts

| Role | Email |
|---|---|
| Platform Administrator | admin@worksphere.example |
| Organization Owner | owner@seed-alpha.example |
| Project Manager | manager@seed-alpha.example |
| Team Member | member@seed-alpha.example |
| Auditor | auditor@seed-alpha.example |

Use the locally configured seed password.

Never commit actual passwords, access tokens, refresh
tokens or JWT signing secrets.

## 13. Current Limitations

- Production HTTPS deployment is pending.
- Distributed authentication rate limiting is pending.
- Automated multi-browser session testing is pending.
- Account recovery and password-reset workflows are
  not included in this implementation.
- Email verification workflows remain pending.
- Complete business API integration remains pending.

See auth-security.md and auth-testing.md for security
considerations and verification evidence.
