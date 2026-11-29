
# WorkSphere Database Entity Relationship Diagram

## 1. Overview

This document describes the proposed PostgreSQL database
relationships for the WorkSphere multi-tenant platform.

The database design contains 19 entities covering identity,
tenant management, project management, authentication,
workflow automation, notifications and reliable event processing.

## 2. Entity Relationship Diagram

```mermaid
erDiagram

    User {
        UUID id PK
        VARCHAR name
        VARCHAR email UK
        TEXT passwordHash
        BOOLEAN isPlatformAdmin
        BOOLEAN isActive
    }

    Organization {
        UUID id PK
        VARCHAR name
        VARCHAR slug UK
        BOOLEAN isActive
    }

    Membership {
        UUID id PK
        UUID userId FK
        UUID organizationId FK
        ENUM role
        BOOLEAN isActive
    }

    Invitation {
        UUID id PK
        UUID organizationId FK
        UUID invitedByMembershipId FK
        VARCHAR email
        ENUM role
        TEXT tokenHash UK
        ENUM status
        TIMESTAMPTZ expiresAt
    }

    Team {
        UUID id PK
        UUID organizationId FK
        VARCHAR name
        BOOLEAN isActive
    }

    TeamMember {
        UUID id PK
        UUID organizationId FK
        UUID teamId FK
        UUID membershipId FK
    }

    Project {
        UUID id PK
        UUID organizationId FK
        UUID teamId FK
        UUID managerMembershipId FK
        UUID createdByMembershipId FK
        VARCHAR name
        VARCHAR key
        ENUM status
        DATE startDate
        DATE dueDate
    }

    Milestone {
        UUID id PK
        UUID organizationId FK
        UUID projectId FK
        UUID createdByMembershipId FK
        VARCHAR name
        ENUM status
        DATE dueDate
    }

    Task {
        UUID id PK
        UUID organizationId FK
        UUID projectId FK
        UUID milestoneId FK
        UUID parentTaskId FK
        UUID assigneeMembershipId FK
        UUID createdByMembershipId FK
        VARCHAR title
        ENUM status
        ENUM priority
        INTEGER version
        DATE dueDate
    }

    Comment {
        UUID id PK
        UUID organizationId FK
        UUID taskId FK
        UUID authorMembershipId FK
        TEXT content
        TIMESTAMPTZ deletedAt
    }

    Attachment {
        UUID id PK
        UUID organizationId FK
        UUID taskId FK
        UUID uploadedByMembershipId FK
        VARCHAR fileName
        TEXT storageKey UK
        BIGINT fileSize
        ENUM status
    }

    ActivityEvent {
        UUID id PK
        UUID organizationId FK
        UUID projectId FK
        UUID taskId FK
        UUID actorMembershipId FK
        VARCHAR eventType
        VARCHAR entityType
        UUID entityId
        VARCHAR eventKey
        JSONB previousData
        JSONB newData
    }

    AuditEvent {
        UUID id PK
        UUID organizationId FK
        UUID actorUserId FK
        UUID actorMembershipId FK
        VARCHAR action
        ENUM outcome
        VARCHAR requestId
        JSONB metadata
    }

    RefreshToken {
        UUID id PK
        UUID userId FK
        UUID familyId
        TEXT tokenHash UK
        UUID replacedByTokenId FK
        TIMESTAMPTZ expiresAt
        TIMESTAMPTZ revokedAt
    }

    ProjectMember {
        UUID id PK
        UUID organizationId FK
        UUID projectId FK
        UUID membershipId FK
    }

    WorkflowRule {
        UUID id PK
        UUID organizationId FK
        UUID projectId FK
        UUID createdByMembershipId FK
        VARCHAR name
        ENUM triggerType
        JSONB conditions
        JSONB actions
        BOOLEAN isActive
        INTEGER version
    }

    Notification {
        UUID id PK
        UUID organizationId FK
        UUID recipientMembershipId FK
        UUID activityEventId FK
        UUID workflowRuleId FK
        ENUM channel
        ENUM status
        VARCHAR deduplicationKey
        TIMESTAMPTZ readAt
    }

    OutboxEvent {
        UUID id PK
        UUID organizationId FK
        VARCHAR eventKey
        VARCHAR eventType
        JSONB payload
        ENUM status
        INTEGER attempts
        TIMESTAMPTZ availableAt
    }

    IdempotencyRecord {
        UUID id PK
        UUID organizationId FK
        UUID actorMembershipId FK
        VARCHAR idempotencyKey
        VARCHAR operation
        VARCHAR requestHash
        ENUM status
        TIMESTAMPTZ expiresAt
    }

    User ||..o{ Membership : joins
    User ||..o{ RefreshToken : owns
    User |o..o{ AuditEvent : performs

    Organization ||..o{ Membership : contains
    Organization ||..o{ Invitation : issues
    Organization ||..o{ Team : owns
    Organization ||..o{ TeamMember : scopes
    Organization ||..o{ Project : owns
    Organization ||..o{ Milestone : scopes
    Organization ||..o{ Task : scopes
    Organization ||..o{ Comment : scopes
    Organization ||..o{ Attachment : scopes
    Organization ||..o{ ActivityEvent : records
    Organization |o..o{ AuditEvent : records
    Organization ||..o{ ProjectMember : scopes
    Organization ||..o{ WorkflowRule : defines
    Organization ||..o{ Notification : owns
    Organization ||..o{ OutboxEvent : publishes
    Organization ||..o{ IdempotencyRecord : tracks

    Membership ||..o{ Invitation : invites
    Membership ||..o{ TeamMember : joins
    Membership ||..o{ Project : manages
    Membership ||..o{ Project : creates
    Membership ||..o{ Milestone : creates
    Membership |o..o{ Task : assigned
    Membership ||..o{ Task : creates
    Membership ||..o{ Comment : writes
    Membership ||..o{ Attachment : uploads
    Membership |o..o{ ActivityEvent : performs
    Membership |o..o{ AuditEvent : performs
    Membership ||..o{ ProjectMember : accesses
    Membership ||..o{ WorkflowRule : creates
    Membership ||..o{ Notification : receives
    Membership ||..o{ IdempotencyRecord : requests

    Team ||..o{ TeamMember : contains
    Team |o..o{ Project : associated

    Project ||..o{ ProjectMember : contains
    Project ||..o{ Milestone : contains
    Project ||..o{ Task : contains
    Project |o..o{ ActivityEvent : records
    Project |o..o{ WorkflowRule : configures

    Milestone |o..o{ Task : groups

    Task |o..o{ Task : parent
    Task ||..o{ Comment : contains
    Task ||..o{ Attachment : contains
    Task |o..o{ ActivityEvent : records

    ActivityEvent |o..o{ Notification : triggers
    WorkflowRule |o..o{ Notification : generates

    RefreshToken |o..o| RefreshToken : replaces
```

## 3. Relationship Cardinality

- One user may belong to multiple organizations.
- One organization may contain multiple memberships.
- One organization may contain multiple teams and projects.
- Teams and memberships have a many-to-many relationship
  through TeamMember.
- Projects and memberships have a many-to-many relationship
  through ProjectMember.
- One project may contain multiple milestones and tasks.
- One milestone may contain multiple tasks.
- One task may contain multiple subtasks.
- One task may contain multiple comments and attachments.
- One user may own multiple refresh tokens.
- One organization may contain multiple workflow rules,
  notifications, activity events and outbox events.


## 4. Tenant Isolation

- Organization is the tenant root.
- Tenant-owned entities contain organizationId.
- Tenant-aware composite foreign keys enforce
  organization consistency across related records.
- Membership provides organization-level role information.
- ProjectMember provides project-level membership information.
- Platform-level users and audit operations are handled
  separately from tenant-level permissions.
- Project-scoped foreign keys enforce milestone and
  parent task consistency.

Database-level tenant isolation has been verified
through 32 PostgreSQL integration tests.

Application-level tenant resolution, authentication
and resource-level authorization remain separate
implementation responsibilities.

## 5. Concurrency and Reliability

- Task version supports optimistic concurrency control.
- ActivityEvent preserves business change history.
- AuditEvent preserves security-sensitive history.
- OutboxEvent supports reliable asynchronous event persistence.
- Notification deduplication keys prevent duplicate records.
- IdempotencyRecord supports duplicate request detection
  and response persistence.
- RefreshToken supports transactional token rotation.

Database integration tests have verified:

- Transaction commit and rollback.
- Concurrent task version checking.
- Stale task version rejection.
- Activity history preservation.
- Duplicate activity event prevention.
- Duplicate outbox event prevention.
- Duplicate notification prevention.
- Idempotency key uniqueness.

Production API-level concurrency handling, request replay,
refresh token rotation, outbox publishing and background
job processing remain pending.

## 6. Diagram Scope

This ER diagram shows the principal entity attributes
and logical relationships.

The physical database schema is implemented using
Prisma ORM 7.10.1 and PostgreSQL 16.

Detailed entity attributes, composite foreign keys,
unique constraints, CHECK constraints and indexes
are documented in database-design.md.

Generic event resource and aggregate references
require application-level validation because they
are not direct foreign keys to every possible entity.

The authoritative physical schema is maintained in:

- backend/prisma/schema.prisma
- backend/prisma/migrations/

The diagram represents logical relationships and does
not replace the physical database schema or migration SQL.

## 7. Implementation Status

| Component | Status |
|---|---|
| Logical database design | Completed |
| Entity relationship diagram | Documented |
| Prisma schema | Implemented |
| Application entities | 19 |
| Prisma enums | 13 |
| Application primary keys | 19 |
| Foreign key constraints | 49 |
| CHECK constraints | 36 |
| Application indexes | 93 |
| Initial database migration | Applied |
| Development database | Verified |
| Isolated test database | Verified |
| Development seed data | 105 records |
| Database integration tests | 163 passed |
| Database tenant isolation tests | 32 passed |
| Concurrent task update tests | 8 passed |
| Idempotency and deduplication tests | 16 passed |

The initial database migration has been applied
successfully to both development and testing databases.

All planned database integration tests have passed.

## 8. Remaining Implementation

- Application-level authentication and authorization.
- Resource-level permission enforcement.
- Production business transaction services.
- HTTP-level optimistic concurrency handling.
- API-level idempotency and response replay.
- Transactional outbox publishing.
- Workflow execution and background job processing.
- Retry and dead-letter handling.
- Restricted production database permissions.
- Production database backup and restore verification.

The database foundation is implemented and verified.
Application-level services and production infrastructure
remain subject to their respective implementation stages.
