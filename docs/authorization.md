# WorkSphere Authorization

## 1. Overview

WorkSphere uses server-side role-based access control,
tenant membership validation and resource-level
authorization.

Frontend route protection improves the user experience
but is not the authoritative security boundary.

## 2. Supported Roles

| Role | Scope |
|---|---|
| Platform Administrator | Platform-level administration |
| Organization Owner | Organization-level administration |
| Project Manager | Authorized project management |
| Team Member | Assigned and authorized project work |
| Auditor | Read-only authorized access |

Platform administration is separate from organization
membership authorization.

Platform administrator status does not automatically
grant access to every tenant resource.

## 3. Authorization Architecture

```mermaid
flowchart TD
    A[Protected API Request] --> B[Authenticate User]
    B --> C[Validate Tenant Membership]
    C --> D[Validate Role Permission]
    D --> E[Validate Resource Access]
    E --> F[Business Service]
    F --> G[(PostgreSQL)]
```

Backend module:

    backend/src/modules/authorization/

| Layer | Responsibility |
|---|---|
| Config | Permission and role definitions |
| Middleware | Request authorization enforcement |
| Services | Tenant and resource authorization rules |
| Repositories | Tenant-scoped database lookups |
| Controllers | Membership response handling |
| Routes | Membership endpoint registration |
| Types | Authorization context contracts |

## 4. Permission Model

Permissions are defined centrally in:

    config/permissions.config.ts
    config/role-permissions.config.ts

Permission categories include:

- Organization management.
- Membership management.
- Invitation management.
- Team management.
- Project access.
- Milestone management.
- Task access.
- Comments.
- Attachments.
- Activity history.
- Workflow management.
- Analytics.
- Audit history.
- Notifications.

Permission definitions and role mappings are separated
from HTTP controllers and database repositories.

The implemented permission matrix is an application
design decision. The configuration files are the
authoritative source for exact permission assignments.

## 5. Role Responsibilities

### Organization Owner

Organization-level administrative permissions and
authorized resource management.

### Project Manager

Project management permissions subject to project
ownership, assignment and resource authorization rules.

### Team Member

Authorized project access and assigned task updates,
subject to resource-level restrictions.

### Auditor

Read-only permissions for authorized organization
resources and audit information.

### Platform Administrator

Platform-level operations requiring explicit platform
administrator authorization.

## 6. Tenant Isolation

Every organization-scoped request must establish an
authorized tenant context.

Tenant authorization verifies:

- Authenticated user identity.
- Valid organization identifier.
- Active organization membership.
- Active user status.
- Active organization status.
- Current organization role.

Tenant context includes:

- User identifier.
- Organization identifier.
- Membership identifier.
- Organization role.

Tenant identity is validated on the server and must not
be trusted solely because it was supplied by the client.

## 7. Resource-Level Authorization

Role permissions alone are insufficient for accessing
individual projects and tasks.

Resource authorization additionally evaluates:

- Resource ownership by the requested organization.
- Project membership.
- Project manager assignment.
- Task assignment.
- Requested operation.
- Applicable role permissions.

Resources belonging to another tenant must not be
accessible through manipulated resource identifiers.

Project and task repositories use tenant-scoped queries.

## 8. Database-Level Isolation

PostgreSQL provides additional protection through:

- Tenant-aware composite foreign keys.
- Referential integrity constraints.
- Unique constraints.
- Organization-scoped relationships.

Database constraints complement application authorization
but do not replace it.

## 9. Frontend Route Protection

| Role | Dashboard |
|---|---|
| Platform Administrator | /platform/dashboard |
| Organization Owner | /organization/dashboard |
| Project Manager | /manager/dashboard |
| Team Member | /member/dashboard |
| Auditor | /auditor/dashboard |

Frontend authorization includes:

- Authentication restoration before protected rendering.
- Active membership retrieval.
- Workspace selection.
- Role validation.
- Unauthorized access handling.
- Login redirection.
- Organization selection reset when sessions change.

Membership endpoint:

    GET /api/v1/auth/memberships

## 10. Authorization Error Handling

| HTTP Status | Meaning |
|---|---|
| 400 | Invalid request or resource identifier |
| 401 | Missing or invalid authentication |
| 403 | Insufficient permissions |
| 404 | Resource unavailable in authorized scope |

Error responses must not expose sensitive internal
database information.

## 11. Business Service Requirements

Future organization, project and task endpoints must
apply the authorization foundation consistently.

Mutation services must additionally:

- Validate allowed update fields.
- Recheck relevant authorization inside transactions
  when concurrent changes can affect permissions.
- Scope database writes to the authorized tenant.
- Preserve audit and activity history where required.
- Prevent unauthorized resource reassignment.

## 12. Current Limitations

Authorization middleware, services and repositories
are implemented and tested.

Complete business endpoints and production mutation
services remain under development.

Some authorization integration tests use test-only
Express routes to verify enforcement independently
of future business modules.

These tests do not establish that unimplemented
business endpoints are production-ready.
