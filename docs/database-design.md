
# WorkSphere - Database Design

## 1. Overview

WorkSphere is a multi-tenant project management and workflow
automation platform.

The database is designed to support organization management,
team collaboration, project management, task tracking,
authentication, authorization, and audit logging.

## 2. Technology Stack

- Database: PostgreSQL 16.11
- ORM: Prisma 7.10.1
- Database Driver: pg 8.23.1
- Driver Adapter: Prisma Adapter PG 7.10.1
- Backend: Node.js, Express.js and TypeScript
- Infrastructure: Docker Compose

## 3. Database Design Objectives

- Maintain normalized relational tables.
- Enforce referential integrity.
- Prevent duplicate records.
- Support multi-tenant architecture.
- Ensure organization-level data isolation.
- Optimize frequently executed queries.
- Support database migrations.
- Maintain activity history and audit records.
- Support secure authentication and authorization.
- Prevent lost updates during concurrent operations.


## 4. Core Database Entities

The WorkSphere database consists of 19 application
entities organized around platform-level identity,
tenant ownership, project management, authentication,
workflow automation and operational reliability.

| No. | Entity | Description |
|---|---|---|
| 1 | User | Platform user accounts |
| 2 | Organization | Tenant organizations |
| 3 | Membership | Organization membership and roles |
| 4 | Invitation | Organization invitations |
| 5 | Team | Organization teams |
| 6 | TeamMember | Team membership |
| 7 | Project | Organization projects |
| 8 | Milestone | Project milestones |
| 9 | Task | Tasks and subtasks |
| 10 | Comment | Task comments |
| 11 | Attachment | File attachment metadata |
| 12 | ActivityEvent | Business activity history |
| 13 | AuditEvent | Security and administrative audit records |
| 14 | RefreshToken | Authentication session management |
| 15 | ProjectMember | Project membership and resource access |
| 16 | WorkflowRule | Workflow automation configuration |
| 17 | Notification | User notification records |
| 18 | OutboxEvent | Reliable business event persistence |
| 19 | IdempotencyRecord | Duplicate request prevention and response storage |

All 19 entities are implemented as Prisma models
and mapped to PostgreSQL application tables.

Prisma also maintains a separate migration history
table, which is not a business entity.


## 5. Multi-Tenant Architecture

WorkSphere will use a shared database and shared schema
multi-tenant architecture.

Each organization represents an independent tenant.

Tenant-owned records will contain an organizationId
or an enforced relationship to their organization.

Tenant isolation will be enforced through:

- Organization-scoped database queries.
- Tenant-aware foreign key constraints.
- Organization membership verification.
- Role-based access control.
- Record-level authorization.
- Cross-tenant access prevention tests.

Tenant isolation must be enforced on the backend.
The client must not be trusted to authorize tenant access.

## 6. User Roles

### Platform-level role

- Platform Administrator

### Organization-level roles

- Organization Owner
- Project Manager
- Team Member
- Auditor

Platform-level privileges will be managed separately
from organization membership permissions.

## 7. Entity Relationships

### 7.1 Identity and Tenant Relationships

- User and Organization: Many-to-Many through Membership.
- Organization and Membership: One-to-Many.
- User and Membership: One-to-Many.
- Organization and Invitation: One-to-Many.
- Membership and Invitation: One-to-Many through inviter.
- User and RefreshToken: One-to-Many.
- RefreshToken and replacement RefreshToken: Optional self-referencing One-to-One.

### 7.2 Team and Project Relationships

- Organization and Team: One-to-Many.
- Team and Membership: Many-to-Many through TeamMember.
- Organization and Project: One-to-Many.
- Team and Project: One-to-Many with optional team assignment.
- Membership and Project: One-to-Many through project manager and creator relationships.
- Project and Membership: Many-to-Many through ProjectMember.
- Project and Milestone: One-to-Many.
- Membership and Milestone: One-to-Many through creator.

### 7.3 Task Management Relationships

- Project and Task: One-to-Many.
- Milestone and Task: One-to-Many with optional milestone assignment.
- Task and Subtask: Self-referencing One-to-Many.
- Membership and Task: One-to-Many through creator and assignee relationships.
- Task and Comment: One-to-Many.
- Membership and Comment: One-to-Many through author.
- Task and Attachment: One-to-Many.
- Membership and Attachment: One-to-Many through uploader.

### 7.4 Activity and Audit Relationships

- Organization and ActivityEvent: One-to-Many.
- Project and ActivityEvent: One-to-Many with optional project reference.
- Task and ActivityEvent: One-to-Many with optional task reference.
- Membership and ActivityEvent: One-to-Many through optional actor membership.
- Organization and AuditEvent: One-to-Many with optional organization reference.
- User and AuditEvent: One-to-Many through optional actor user.
- Membership and AuditEvent: One-to-Many through optional actor membership.

### 7.5 Workflow and Notification Relationships

- Organization and WorkflowRule: One-to-Many.
- Project and WorkflowRule: One-to-Many with optional project reference.
- Membership and WorkflowRule: One-to-Many through creator.
- Organization and Notification: One-to-Many.
- Membership and Notification: One-to-Many through recipient.
- ActivityEvent and Notification: One-to-Many with optional activity event reference.
- WorkflowRule and Notification: One-to-Many with optional workflow rule reference.

### 7.6 Reliability and Idempotency Relationships

- Organization and OutboxEvent: One-to-Many.
- Organization and IdempotencyRecord: One-to-Many.
- Membership and IdempotencyRecord: One-to-Many through actor membership.

### 7.7 Relationship Integrity

Tenant-owned relationships use organization-aware
composite foreign keys where required.

Project-scoped relationships enforce project consistency
for task milestones and parent tasks.

Many-to-Many relationships are implemented through
explicit association entities.

Polymorphic entity and aggregate identifiers are not
direct foreign keys and require application-level validation.

Database relationships enforce structural integrity.
Authenticated resource access and business permissions
must be enforced separately by application services.

Detailed entity attributes are documented in Section 17.
The entity relationship diagram is maintained in
`docs/database-erd.md`.


## 8. Database Constraints

The database will use:

- Primary key constraints.
- Foreign key constraints.
- Unique constraints.
- NOT NULL constraints.
- Composite unique constraints.
- Tenant-aware composite foreign keys.
- CHECK constraints where appropriate.

Duplicate organization memberships and team memberships
must be prevented at the database level.

Cross-tenant relationships must not be permitted.

## 9. Indexing Strategy

Indexes will be considered for:

- User email.
- Organization identifiers.
- Organization membership lookups.
- Project identifiers.
- Task status.
- Task due dates.
- Task assignment lookups.
- Activity event timestamps.
- Audit event timestamps.

Composite indexes will be designed according to
tenant-scoped query patterns.

Existing indexes created by primary key and unique
constraints will not be unnecessarily duplicated.

## 10. Data Integrity

- UUID-based primary keys.
- Consistent creation and update timestamps.
- Explicit referential actions.
- Transaction-based operations.
- Controlled deletion behavior.
- Optimistic concurrency control for task updates.
- Duplicate request and event prevention.

## 11. Security Considerations

- Passwords must be stored as secure hashes.
- Refresh tokens must be stored as secure hashes.
- Database credentials must remain outside source control.
- Application database access must follow least privilege.
- Database queries must enforce tenant ownership.
- Sensitive credentials must not appear in logs.
- Audit records must be protected from unauthorized changes.

## 12. Migration Strategy

Prisma Migrate will be used to manage database schema changes.

Migration files will be committed to version control.

Development and production migration workflows
will be documented separately.

Destructive schema changes must be reviewed before execution.

## 13. Database Testing Strategy

Database integration tests will verify:

- Successful record creation and retrieval.
- Foreign key enforcement.
- Unique constraint enforcement.
- Invalid data rejection.
- Cross-tenant relationship rejection.
- Tenant isolation.
- Transaction rollback.
- Concurrent task updates.
- Duplicate event prevention.
- Migration execution.

## 14. Database Persistence

PostgreSQL runs inside a Docker container.

- Container port: 5432
- Host port: 5433
- Host address: 127.0.0.1
- Database name: worksphere
- Persistent volume: worksphere_postgres_data

Database persistence has been verified by removing
and recreating the PostgreSQL container.


## 15. Implementation Status

### Completed Database Foundation

- PostgreSQL 16 environment setup.
- Development and testing Docker Compose configurations.
- Database authentication and connectivity verification.
- Persistent database volume verification.
- Centralized environment configuration.
- Normalized database entity design.
- Entity relationship diagram documentation.
- Prisma ORM and PostgreSQL driver adapter integration.
- Implementation of 19 Prisma models and 13 enums.
- Database constraints and indexes.
- Initial database migration.
- Development seed data and execution guards.
- Database connection pooling and timeout configuration.
- Database health and readiness checks.
- Graceful database disconnection.
- Database error mapping.
- Isolated PostgreSQL integration testing.
- Foreign key, unique and CHECK constraint testing.
- Database-level tenant isolation testing.
- Transaction commit and rollback testing.
- Concurrent task update testing.
- Idempotency and event deduplication testing.
- Statement and lock timeout testing.
- Database error mapping testing.

### Verified Implementation Results

| Metric | Result |
|---|---:|
| Application database tables | 19 |
| Prisma enums | 13 |
| Application primary keys | 19 |
| Foreign keys | 49 |
| CHECK constraints | 36 |
| Application indexes | 93 |
| Development seed records | 105 |
| Remaining test database records | 0 |
| PostgreSQL integration tests passed | 163 |
| Backend unit and API tests passed | 210 |
| Backend statement coverage | 100% |
| Backend branch coverage | 100% |
| Backend function coverage | 100% |
| Backend line coverage | 100% |

### Pending Application and Production Work

- Production authentication and authorization services.
- Resource-level access control.
- Production business repositories and services.
- Production transaction and concurrency handling.
- API-level request idempotency.
- Background job processing and retry mechanisms.
- Transactional outbox publishing.
- Restricted database runtime permissions.
- Separate database migration permissions.
- Database backup and restore verification.
- Production database monitoring and deployment.

The database foundation has been implemented and tested.

The verified database behaviours provide the foundation
for subsequent application services but do not establish
completion of those services.

Detailed implementation evidence, testing results and
remaining limitations are documented in Section 21.


## 16. Assessment Alignment

This database design supports the following
WorkSphere project assessments:

- Assessment 02: Node.js/Express Core API.
- Assessment 03: PostgreSQL Data Model.
- Assessment 04: Authentication and Authorization.
- Assessment 12: Testing and Quality Assurance.

The database design will be extended as additional
WorkSphere modules are implemented.

## 17. Detailed Entity and Attribute Design

### 17.1 User Entity

Stores platform-level user identity and authentication information.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| name | VARCHAR(100) | NOT NULL |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| passwordHash | TEXT | NOT NULL |
| isPlatformAdmin | BOOLEAN | DEFAULT false |
| isActive | BOOLEAN | DEFAULT true |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Design Decisions

- UUID is used as the primary key.
- Email addresses must be normalized before storage.
- Passwords must never be stored in plain text.
- Platform administrator privileges are managed separately.
- Organization-specific roles are stored in Membership.
- A user may belong to multiple organizations.
- Inactive accounts must not be allowed to authenticate.
- Timestamps are stored using timezone-aware data types.

### 17.2 Organization Entity

Represents an independent tenant within the WorkSphere platform.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| name | VARCHAR(150) | NOT NULL |
| slug | VARCHAR(150) | UNIQUE, NOT NULL |
| description | TEXT | Optional |
| isActive | BOOLEAN | NOT NULL, DEFAULT true |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Design Decisions

- Each organization represents an independent tenant.
- UUID is used as the primary key.
- Slug provides a unique URL-friendly organization identifier.
- Organization names do not need to be globally unique.
- Organization ownership is managed through Membership.
- Tenant-owned records must reference their organization.
- Inactive organizations must not permit normal tenant operations.
- Cross-tenant access must be prevented.
- Organization deletion must follow controlled referential actions.
- Timestamps use timezone-aware data types.

### 17.3 Membership Entity

Represents the relationship between a user and an organization,
including organization-specific roles and membership status.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| userId | UUID | Foreign Key, NOT NULL |
| organizationId | UUID | Foreign Key, NOT NULL |
| role | ENUM | NOT NULL |
| isActive | BOOLEAN | NOT NULL, DEFAULT true |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Organization Roles

- ORGANIZATION_OWNER
- PROJECT_MANAGER
- TEAM_MEMBER
- AUDITOR

#### Foreign Keys

- userId references User(id).
- organizationId references Organization(id).

#### Unique Constraints

- UNIQUE (organizationId, userId)
- UNIQUE (organizationId, id)

#### Indexes

- INDEX (userId)
- INDEX (organizationId, role)

#### Design Decisions

- A user may belong to multiple organizations.
- An organization may contain multiple users.
- Each membership belongs to exactly one organization.
- Duplicate organization memberships are prohibited.
- Organization roles are independent of platform-level privileges.
- Inactive memberships must not authorize tenant access.
- Membership must be verified before accessing tenant resources.
- Composite unique constraints support tenant-aware foreign keys.
- The last active organization owner must not be removed
  or deactivated without transferring ownership.
- Ownership changes must be handled transactionally.
- Project-level access must also be verified separately.

### 17.4 Invitation Entity

Stores secure invitations for users to join an organization.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| invitedByMembershipId | UUID | Foreign Key, NOT NULL |
| email | VARCHAR(255) | NOT NULL |
| role | ENUM | NOT NULL |
| tokenHash | TEXT | UNIQUE, NOT NULL |
| status | ENUM | NOT NULL, DEFAULT PENDING |
| expiresAt | TIMESTAMPTZ | NOT NULL |
| acceptedAt | TIMESTAMPTZ | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Invitation Status

- PENDING
- ACCEPTED
- EXPIRED
- REVOKED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, invitedByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (tokenHash)
- Only one pending invitation per organization and email,
  enforced using a partial unique index.

#### Indexes

- INDEX (organizationId, status)
- INDEX (status, expiresAt)

#### Design Decisions

- Invitations must belong to a specific organization.
- Only authorized organization members can send invitations.
- Invitation email addresses must be normalized.
- Invitation tokens must be securely generated.
- Only token hashes are stored in the database.
- Expired or revoked invitations cannot be accepted.
- Invitation tokens must be single-use.
- Duplicate pending invitations must be prevented.
- Expired pending invitations must be transitioned before reissuing.
- Invitation acceptance and membership creation must occur
  within a single database transaction.
- Concurrent acceptance requests must not create duplicate memberships.
- The accepting user's verified email must match the invitation email.
- Cross-tenant invitation operations must be prohibited.
- Platform administrator privileges cannot be granted through
  organization invitations.

### 17.5 Team Entity

Represents a team belonging to a specific organization.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| description | TEXT | Optional |
| isActive | BOOLEAN | NOT NULL, DEFAULT true |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Foreign Keys

- organizationId references Organization(id).

#### Unique Constraints

- UNIQUE (organizationId, name)
- UNIQUE (organizationId, id)

#### Indexes

- INDEX (organizationId, isActive)

#### Design Decisions

- Each team belongs to exactly one organization.
- An organization may contain multiple teams.
- Team names must be unique within an organization.
- Different organizations may use the same team name.
- Team membership is managed through TeamMember.
- Only authorized organization members can manage teams.
- Inactive teams must not accept new assignments.
- Team queries must be scoped to the organization.
- Composite unique constraints support tenant-aware foreign keys.
- Team deletion must follow controlled referential actions.
- Cross-tenant team access must be prohibited.

### 17.6 TeamMember Entity

Represents the relationship between a team and an
organization membership.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| teamId | UUID | Foreign Key, NOT NULL |
| membershipId | UUID | Foreign Key, NOT NULL |
| createdAt | TIMESTAMPTZ | DEFAULT now() |

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, teamId) references
  Team(organizationId, id).
- (organizationId, membershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, teamId, membershipId)

#### Indexes

- INDEX (organizationId, membershipId)

#### Design Decisions

- A team may contain multiple organization members.
- An organization member may belong to multiple teams.
- Duplicate team memberships must be prevented.
- Team and membership must belong to the same organization.
- Composite foreign keys enforce tenant-aware relationships.
- Only active organization members can be added to active teams.
- Only authorized users can manage team memberships.
- Team membership does not automatically grant administrative privileges.
- Organization membership permissions must be verified separately.
- Cross-tenant team assignments must be prohibited.
- Membership changes must be recorded in the activity history.
- Team membership removal must not delete the user account
  or organization membership.

### 17.7 Project Entity

Represents a project belonging to a specific organization.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| teamId | UUID | Foreign Key, Optional |
| managerMembershipId | UUID | Foreign Key, NOT NULL |
| createdByMembershipId | UUID | Foreign Key, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| key | VARCHAR(20) | NOT NULL |
| description | TEXT | Optional |
| status | ENUM | NOT NULL, DEFAULT PLANNED |
| startDate | DATE | Optional |
| dueDate | DATE | Optional |
| completedAt | TIMESTAMPTZ | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Project Status

- PLANNED
- IN_PROGRESS
- ON_HOLD
- COMPLETED
- CANCELLED
- ARCHIVED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, teamId) references
  Team(organizationId, id).
- (organizationId, managerMembershipId) references
  Membership(organizationId, id).
- (organizationId, createdByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, key)
- UNIQUE (organizationId, id)

#### Check Constraints

- dueDate must not be earlier than startDate
  when both dates are provided.

#### Indexes

- INDEX (organizationId, status)
- INDEX (organizationId, managerMembershipId)
- INDEX (organizationId, teamId)
- INDEX (organizationId, dueDate)

#### Design Decisions

- Each project belongs to exactly one organization.
- An organization may contain multiple projects.
- Project keys must be unique within an organization.
- A project may optionally be associated with a team.
- Each project must have an authorized project manager.
- Project managers and creators must belong to the same organization.
- Only active and authorized memberships may create or manage projects.
- Project access must be enforced at the resource level.
- Project status transitions must be validated.
- Project completion must maintain a completion timestamp.
- Project changes must be recorded in the activity history.
- Project archiving must preserve historical records.
- Project deletion must follow controlled referential actions.
- Cross-tenant project access and assignments must be prohibited.
- Composite foreign keys enforce tenant-aware relationships.

### 17.8 Milestone Entity

Represents an important target or delivery checkpoint
within a project.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| projectId | UUID | Foreign Key, NOT NULL |
| createdByMembershipId | UUID | Foreign Key, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| description | TEXT | Optional |
| status | ENUM | NOT NULL, DEFAULT PENDING |
| startDate | DATE | Optional |
| dueDate | DATE | NOT NULL |
| completedAt | TIMESTAMPTZ | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Milestone Status

- PENDING
- IN_PROGRESS
- COMPLETED
- CANCELLED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, projectId) references
  Project(organizationId, id).
- (organizationId, createdByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, projectId, id)

#### Check Constraints

- dueDate must not be earlier than startDate
  when startDate is provided.

#### Indexes

- INDEX (organizationId, projectId, status)
- INDEX (organizationId, dueDate)

#### Design Decisions

- Each milestone belongs to exactly one project.
- A project may contain multiple milestones.
- Milestones and projects must belong to the same organization.
- A milestone may contain multiple tasks.
- Only authorized project members can manage milestones.
- Milestone status transitions must be validated.
- Completed milestones must maintain a completion timestamp.
- Overdue milestones are calculated using dueDate and status.
- Milestone changes must be recorded in the activity history.
- Milestone deletion must follow controlled referential actions.
- Cross-tenant milestone access must be prohibited.
- Composite foreign keys enforce tenant-aware relationships.

### 17.9 Task Entity

Represents a task or subtask within an organization project.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| projectId | UUID | Foreign Key, NOT NULL |
| milestoneId | UUID | Foreign Key, Optional |
| parentTaskId | UUID | Foreign Key, Optional |
| assigneeMembershipId | UUID | Foreign Key, Optional |
| createdByMembershipId | UUID | Foreign Key, NOT NULL |
| title | VARCHAR(200) | NOT NULL |
| description | TEXT | Optional |
| status | ENUM | NOT NULL, DEFAULT TODO |
| priority | ENUM | NOT NULL, DEFAULT MEDIUM |
| startDate | DATE | Optional |
| dueDate | DATE | Optional |
| completedAt | TIMESTAMPTZ | Optional |
| version | INTEGER | NOT NULL, DEFAULT 1 |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Task Status

- TODO
- IN_PROGRESS
- IN_REVIEW
- BLOCKED
- COMPLETED
- CANCELLED

#### Task Priority

- LOW
- MEDIUM
- HIGH
- URGENT

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, projectId) references
  Project(organizationId, id).
- (organizationId, projectId, milestoneId) references
  Milestone(organizationId, projectId, id).
- (organizationId, projectId, parentTaskId) references
  Task(organizationId, projectId, id).
- (organizationId, assigneeMembershipId) references
  Membership(organizationId, id).
- (organizationId, createdByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, id)
- UNIQUE (organizationId, projectId, id)

#### Check Constraints

- version must be greater than or equal to 1.
- parentTaskId must not equal the task id.
- dueDate must not be earlier than startDate
  when both dates are provided.

#### Indexes

- INDEX (organizationId, projectId, status)
- INDEX (organizationId, assigneeMembershipId, status)
- INDEX (organizationId, status, dueDate)
- INDEX (organizationId, projectId, milestoneId)
- INDEX (organizationId, projectId, parentTaskId)

#### Design Decisions

- Each task belongs to exactly one project.
- A task may optionally belong to a milestone.
- A task may have multiple subtasks.
- Subtasks must belong to the same project as their parent.
- Circular task hierarchies must be prevented.
- Tasks may remain unassigned.
- Task assignees must be active and authorized project members.
- Task status transitions must be validated.
- Completed tasks must maintain a completion timestamp.
- Overdue tasks are calculated using dueDate and status.
- Optimistic concurrency control uses the version attribute.
- Every successful task update must increment the version.
- Stale update requests must return HTTP 409 Conflict.
- Task updates and activity events must be saved transactionally.
- Notification events must be persisted reliably with task updates.
- Duplicate notifications must be prevented during retries.
- Task deletion must follow controlled referential actions.
- Cross-tenant task access and assignments must be prohibited.
- Composite foreign keys enforce tenant-aware relationships.

### 17.10 Comment Entity

Stores comments and discussions associated with tasks
and subtasks within an organization.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| taskId | UUID | Foreign Key, NOT NULL |
| authorMembershipId | UUID | Foreign Key, NOT NULL |
| content | TEXT | NOT NULL |
| deletedAt | TIMESTAMPTZ | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, taskId) references
  Task(organizationId, id).
- (organizationId, authorMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, id)

#### Check Constraints

- Comment content must not be empty or whitespace-only.

#### Indexes

- INDEX (organizationId, taskId, createdAt)
- INDEX (organizationId, authorMembershipId)

#### Design Decisions

- Each comment belongs to exactly one task.
- A task may contain multiple comments.
- Comments may also be associated with subtasks.
- Comment authors must belong to the same organization.
- Only authorized project members can create comments.
- Comment editing and deletion require appropriate permissions.
- Comment content must be validated on the server.
- Soft deletion preserves historical references.
- Deleted comments must be excluded from normal queries.
- Comment creation, editing and deletion must be recorded
  in the activity history.
- Comment changes and related activity events must be
  saved transactionally.
- Cross-tenant comment access must be prohibited.
- Composite foreign keys enforce tenant-aware relationships.

### 17.11 Attachment Entity

Stores metadata for files attached to tasks and subtasks
within an organization.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| taskId | UUID | Foreign Key, NOT NULL |
| uploadedByMembershipId | UUID | Foreign Key, NOT NULL |
| fileName | VARCHAR(255) | NOT NULL |
| storageKey | TEXT | UNIQUE, NOT NULL |
| mimeType | VARCHAR(150) | NOT NULL |
| fileSize | BIGINT | NOT NULL |
| checksum | VARCHAR(64) | Optional |
| status | ENUM | NOT NULL, DEFAULT PENDING |
| deletedAt | TIMESTAMPTZ | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Attachment Status

- PENDING
- AVAILABLE
- FAILED
- DELETED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, taskId) references
  Task(organizationId, id).
- (organizationId, uploadedByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (storageKey)
- UNIQUE (organizationId, id)

#### Check Constraints

- fileSize must be greater than zero.
- fileName must not be empty or whitespace-only.

#### Indexes

- INDEX (organizationId, taskId, createdAt)
- INDEX (organizationId, uploadedByMembershipId)
- INDEX (organizationId, status)

#### Design Decisions

- Each attachment belongs to exactly one task.
- A task may contain multiple attachments.
- Attachments and uploaders must belong to the same organization.
- Actual files are stored in external object storage.
- PostgreSQL stores file metadata and storage references.
- Storage keys must be unique and tenant-scoped.
- File names must not be used directly as storage paths.
- File types and sizes must be validated on the server.
- Uploaded files must be verified before becoming available.
- Only authorized project members can upload or download files.
- Object storage must remain private.
- Temporary signed URLs may be generated after authorization.
- File checksums may be used for integrity verification.
- Soft deletion preserves historical metadata.
- Failed uploads and orphaned files must be cleaned up safely.
- File upload and deletion retries must be idempotent.
- Attachment changes must be recorded in the activity history.
- Cross-tenant attachment access must be prohibited.
- Composite foreign keys enforce tenant-aware relationships.


### 17.12 ActivityEvent Entity

Stores business activity history for organization resources.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| projectId | UUID | Foreign Key, Optional |
| taskId | UUID | Foreign Key, Optional |
| actorMembershipId | UUID | Foreign Key, Optional |
| eventType | VARCHAR(100) | NOT NULL |
| entityType | VARCHAR(50) | NOT NULL |
| entityId | UUID | NOT NULL |
| eventKey | VARCHAR(255) | NOT NULL |
| previousData | JSONB | Optional |
| newData | JSONB | Optional |
| metadata | JSONB | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, projectId) references
  Project(organizationId, id).
- (organizationId, projectId, taskId) references
  Task(organizationId, projectId, id).
- (organizationId, actorMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, eventKey)
- UNIQUE (organizationId, id)

#### Check Constraints

- projectId must be present when taskId is present.

#### Indexes

- INDEX (organizationId, createdAt)
- INDEX (organizationId, projectId, createdAt)
- INDEX (organizationId, taskId, createdAt)
- INDEX (organizationId, entityType, entityId, createdAt)

#### Design Decisions

- Activity events must belong to a specific organization.
- Activity history must be append-only.
- System-generated events may have no actor membership.
- Business changes and corresponding activity events
  must be persisted within the same transaction.
- Event keys must prevent duplicate activity events.
- Previous and new values support change tracking.
- Sensitive information must not be stored in event payloads.
- Task status transitions must preserve historical timestamps.
- Activity events support productivity, cycle-time,
  workload and delivery analytics.
- Generic entity references must be validated by the service.
- Historical events must survive resource archiving.
- Cross-tenant activity access must be prohibited.


### 17.13 AuditEvent Entity

Stores security-sensitive and administrative audit records.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, Optional |
| actorUserId | UUID | Foreign Key, Optional |
| actorMembershipId | UUID | Foreign Key, Optional |
| action | VARCHAR(100) | NOT NULL |
| resourceType | VARCHAR(50) | Optional |
| resourceId | UUID | Optional |
| outcome | ENUM | NOT NULL |
| requestId | VARCHAR(100) | Optional |
| ipAddress | INET | Optional |
| userAgent | TEXT | Optional |
| metadata | JSONB | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |

#### Audit Outcome

- SUCCESS
- FAILURE
- DENIED

#### Foreign Keys

- organizationId references Organization(id).
- actorUserId references User(id).
- (organizationId, actorMembershipId) references
  Membership(organizationId, id).

#### Check Constraints

- organizationId must be present when
  actorMembershipId is present.

#### Indexes

- INDEX (organizationId, createdAt)
- INDEX (actorUserId, createdAt)
- INDEX (organizationId, action, createdAt)
- INDEX (requestId)
- INDEX (outcome, createdAt)

#### Design Decisions

- Audit events must be append-only.
- Audit logs must record security-sensitive operations.
- Platform-level audit events may have no organization.
- Failed authentication attempts may have no known actor.
- Actor user and membership identities must be consistent.
- Unauthorized access attempts must be recorded safely.
- Role changes and administrative operations must be audited.
- Passwords, tokens and credentials must never be logged.
- Audit access must require appropriate authorization.
- Organization auditors may access only their tenant logs.
- Platform-wide audit access must be separately authorized.
- Audit retention must follow a documented policy.
- Audit records must be protected against unauthorized changes.


### 17.14 RefreshToken Entity

Stores hashed refresh tokens for secure session management,
token rotation and session revocation.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| userId | UUID | Foreign Key, NOT NULL |
| familyId | UUID | NOT NULL |
| tokenHash | TEXT | UNIQUE, NOT NULL |
| replacedByTokenId | UUID | Foreign Key, Optional |
| expiresAt | TIMESTAMPTZ | NOT NULL |
| revokedAt | TIMESTAMPTZ | Optional |
| lastUsedAt | TIMESTAMPTZ | Optional |
| revocationReason | VARCHAR(100) | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |

#### Foreign Keys

- userId references User(id).
- (userId, familyId, replacedByTokenId) references
  RefreshToken(userId, familyId, id).

#### Unique Constraints

- UNIQUE (tokenHash)
- UNIQUE (userId, familyId, id)
- UNIQUE (replacedByTokenId)

#### Check Constraints

- expiresAt must be later than createdAt.
- replacedByTokenId must not equal the token id.

#### Indexes

- INDEX (userId, revokedAt)
- INDEX (userId, familyId)
- INDEX (expiresAt)

#### Design Decisions

- Refresh tokens must never be stored in plain text.
- Refresh tokens must have a limited lifetime.
- Refresh token rotation must be transactional.
- Each successful rotation must invalidate the old token.
- Concurrent refresh requests must not create multiple
  valid replacement tokens.
- Token families support refresh token reuse detection.
- Detected token reuse must revoke the affected token family.
- Logout must revoke the relevant refresh session.
- Account deactivation must revoke active sessions.
- Expired tokens must not be accepted.
- Tenant permissions must be verified independently.
- Expired token records may be cleaned up according
  to the security retention policy.


### 17.15 ProjectMember Entity

Represents explicit project-level access assignments
for organization memberships.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| projectId | UUID | Foreign Key, NOT NULL |
| membershipId | UUID | Foreign Key, NOT NULL |
| createdAt | TIMESTAMPTZ | DEFAULT now() |

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, projectId) references
  Project(organizationId, id).
- (organizationId, membershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, projectId, membershipId)

#### Indexes

- INDEX (organizationId, membershipId)

#### Design Decisions

- A project may contain multiple organization members.
- An organization member may access multiple projects.
- Duplicate project memberships must be prevented.
- Project members must belong to the same organization.
- Only active memberships can receive project access.
- Project membership does not override organization roles.
- ProjectMember is the explicit project access assignment.
- Team association alone does not automatically grant
  project access.
- Project managers must have appropriate project access.
- Organization owner and auditor access must follow
  the documented authorization policy.
- Project membership changes must be recorded in
  the activity history.
- Cross-tenant project assignments must be prohibited.


### 17.16 WorkflowRule Entity

Stores configurable workflow automation rules for
organization and project events.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| projectId | UUID | Foreign Key, Optional |
| createdByMembershipId | UUID | Foreign Key, NOT NULL |
| name | VARCHAR(150) | NOT NULL |
| description | TEXT | Optional |
| triggerType | ENUM | NOT NULL |
| conditions | JSONB | NOT NULL |
| actions | JSONB | NOT NULL |
| isActive | BOOLEAN | NOT NULL, DEFAULT true |
| version | INTEGER | NOT NULL, DEFAULT 1 |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Workflow Trigger Types

- TASK_CREATED
- TASK_STATUS_CHANGED
- TASK_ASSIGNED
- TASK_DUE_SOON
- TASK_OVERDUE
- TASK_COMPLETED
- PROJECT_STATUS_CHANGED

#### Supported Workflow Actions

- SEND_NOTIFICATION
- SEND_EMAIL
- UPDATE_TASK_STATUS
- ASSIGN_TASK
- SCHEDULE_REMINDER

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, projectId) references
  Project(organizationId, id).
- (organizationId, createdByMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, id)

#### Check Constraints

- version must be greater than or equal to 1.

#### Indexes

- INDEX (organizationId, triggerType, isActive)
- INDEX (organizationId, projectId, isActive)

#### Design Decisions

- Workflow rules must belong to a specific organization.
- Rules may apply to an organization or a specific project.
- Conditions and actions must follow validated JSON schemas.
- Arbitrary executable code must not be accepted.
- Only authorized users can manage workflow rules.
- Disabled rules must not be executed.
- Workflow actions must respect tenant boundaries.
- Workflow execution must use stable idempotency keys.
- Workflow retries must not repeat completed actions.
- Rule versions must support consistent execution.
- Recursive automation loops must be prevented.
- Workflow changes must be audited.
- Workflow execution failures must be recorded safely.


### 17.17 Notification Entity

Stores user notifications generated by business events,
workflow rules and background jobs.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| recipientMembershipId | UUID | Foreign Key, NOT NULL |
| activityEventId | UUID | Foreign Key, Optional |
| workflowRuleId | UUID | Foreign Key, Optional |
| type | VARCHAR(100) | NOT NULL |
| channel | ENUM | NOT NULL |
| title | VARCHAR(200) | NOT NULL |
| message | TEXT | NOT NULL |
| deduplicationKey | VARCHAR(255) | NOT NULL |
| status | ENUM | NOT NULL, DEFAULT PENDING |
| scheduledAt | TIMESTAMPTZ | Optional |
| sentAt | TIMESTAMPTZ | Optional |
| readAt | TIMESTAMPTZ | Optional |
| failureReason | TEXT | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Notification Channel

- IN_APP
- EMAIL

#### Notification Status

- PENDING
- PROCESSING
- SENT
- FAILED
- CANCELLED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, recipientMembershipId) references
  Membership(organizationId, id).
- (organizationId, activityEventId) references
  ActivityEvent(organizationId, id).
- (organizationId, workflowRuleId) references
  WorkflowRule(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, recipientMembershipId,
  channel, deduplicationKey)

#### Indexes

- INDEX (organizationId, recipientMembershipId, readAt)
- INDEX (organizationId, recipientMembershipId, createdAt)
- INDEX (status, scheduledAt)

#### Design Decisions

- Notifications must belong to a specific organization.
- Recipients must belong to the same organization.
- Notifications may be generated by activity events
  or workflow rules.
- Stable deduplication keys must prevent duplicate records.
- Notification creation must support safe retries.
- Delivery status must be tracked separately from read status.
- Background workers must process pending notifications.
- Failed notifications must support controlled retries.
- External delivery should use provider idempotency
  mechanisms where available.
- Recipients must only access their own notifications.
- Resource access must be revalidated when necessary.
- Notification messages must not expose sensitive information.
- Cross-tenant notification access must be prohibited.


### 17.18 OutboxEvent Entity

Stores durable events for reliable asynchronous processing
and communication with background workers.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| eventKey | VARCHAR(255) | NOT NULL |
| eventType | VARCHAR(100) | NOT NULL |
| aggregateType | VARCHAR(50) | NOT NULL |
| aggregateId | UUID | NOT NULL |
| payload | JSONB | NOT NULL |
| status | ENUM | NOT NULL, DEFAULT PENDING |
| attempts | INTEGER | NOT NULL, DEFAULT 0 |
| maxAttempts | INTEGER | NOT NULL, DEFAULT 5 |
| availableAt | TIMESTAMPTZ | DEFAULT now() |
| lockedAt | TIMESTAMPTZ | Optional |
| lockedBy | VARCHAR(150) | Optional |
| processedAt | TIMESTAMPTZ | Optional |
| lastError | TEXT | Optional |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Outbox Event Status

- PENDING
- PROCESSING
- PROCESSED
- FAILED
- DEAD_LETTER

#### Foreign Keys

- organizationId references Organization(id).

#### Unique Constraints

- UNIQUE (organizationId, eventKey)

#### Check Constraints

- attempts must be greater than or equal to zero.
- maxAttempts must be greater than zero.

#### Indexes

- INDEX (status, availableAt)
- INDEX (status, lockedAt)
- INDEX (organizationId, createdAt)
- INDEX (organizationId, aggregateType, aggregateId)

#### Design Decisions

- Outbox events must be persisted in the same transaction
  as the corresponding business changes.
- Events must not be lost during Redis or worker outages.
- Background dispatchers publish events to the job queue.
- Event keys must remain stable across retries.
- Concurrent workers must claim events safely.
- Processing locks must support expiration and recovery.
- Failed events must use controlled retry backoff.
- Exhausted retries must move events to dead-letter status.
- Worker restarts must not permanently lose pending events.
- Event delivery follows at-least-once semantics.
- Consumers must implement idempotent processing.
- Queue publication and consumer completion are separate
  operations and must not be treated as exactly-once delivery.
- Payloads must not contain passwords or credentials.
- Processed events must follow a documented retention policy.


### 17.19 IdempotencyRecord Entity

Stores request processing records to prevent duplicate
business operations during client or service retries.

| Attribute | Data Type | Constraints |
|---|---|---|
| id | UUID | Primary Key |
| organizationId | UUID | Foreign Key, NOT NULL |
| actorMembershipId | UUID | Foreign Key, NOT NULL |
| idempotencyKey | VARCHAR(255) | NOT NULL |
| operation | VARCHAR(150) | NOT NULL |
| requestHash | VARCHAR(64) | NOT NULL |
| status | ENUM | NOT NULL, DEFAULT PROCESSING |
| responseStatus | INTEGER | Optional |
| responseBody | JSONB | Optional |
| lockedUntil | TIMESTAMPTZ | Optional |
| expiresAt | TIMESTAMPTZ | NOT NULL |
| createdAt | TIMESTAMPTZ | DEFAULT now() |
| updatedAt | TIMESTAMPTZ | Automatically maintained |

#### Idempotency Status

- PROCESSING
- COMPLETED
- FAILED

#### Foreign Keys

- organizationId references Organization(id).
- (organizationId, actorMembershipId) references
  Membership(organizationId, id).

#### Unique Constraints

- UNIQUE (organizationId, actorMembershipId,
  operation, idempotencyKey)

#### Check Constraints

- expiresAt must be later than createdAt.
- responseStatus must be between 100 and 599
  when provided.

#### Indexes

- INDEX (expiresAt)
- INDEX (status, lockedUntil)

#### Design Decisions

- Idempotency keys must be scoped to the tenant,
  authenticated actor and operation.
- Request hashes must detect conflicting key reuse.
- Identical completed requests may return the
  previously recorded response.
- Reusing a key with a different request payload
  must return a conflict error.
- Concurrent requests must not execute the same
  protected business operation multiple times.
- Business changes and completed idempotency records
  must be persisted transactionally where possible.
- Processing locks must support safe recovery.
- Failed requests must follow documented retry rules.
- Authentication and authorization must be checked
  before replaying stored responses.
- Stored responses must not contain credentials
  or sensitive authentication tokens.
- Expired records must be cleaned up safely.
- External events and background jobs require their
  own stable deduplication mechanisms.


## 18. Transaction and Concurrency Strategy

### 18.1 Task Updates

- Validate the authenticated user and tenant membership.
- Verify resource-level project permissions.
- Validate the requested task changes.
- Require the expected task version.
- Update the task only when its current version matches
  the expected version.
- Increment the task version atomically.
- Return HTTP 409 Conflict for stale versions.
- Create the corresponding activity event.
- Persist the corresponding outbox event.
- Commit all database changes in a single transaction.
- Roll back all changes when the transaction fails.

### 18.2 Invitation Acceptance

- Validate the invitation token hash.
- Verify invitation status and expiration.
- Verify the accepting user's email.
- Prevent concurrent invitation acceptance.
- Create or reactivate the appropriate membership.
- Mark the invitation as accepted.
- Record the corresponding activity event.
- Commit the changes in a single transaction.

### 18.3 Refresh Token Rotation

- Validate the current refresh token.
- Verify token expiration and revocation status.
- Lock or conditionally update the existing token.
- Generate a new refresh token.
- Store only the new token hash.
- Revoke the previous token.
- Link the previous token to its replacement.
- Commit the rotation transaction.
- Detect and handle revoked token reuse.

### 18.4 Notification and Workflow Processing

- Persist business events using the transactional outbox.
- Publish events to the background job queue.
- Use stable event and action identifiers.
- Validate workflow conditions and permissions.
- Prevent duplicate notification creation.
- Make workflow actions idempotent.
- Apply retry backoff for temporary failures.
- Move exhausted jobs to dead-letter handling.
- Recover unfinished processing after worker restarts.

### 18.5 Tenant Isolation

- Resolve tenant identity from authenticated context.
- Verify active organization membership.
- Apply organization-scoped database queries.
- Enforce tenant-aware foreign key relationships.
- Validate project-level access independently.
- Reject unauthorized cross-tenant operations.
- Record security-sensitive access attempts.


## 19. Analytics Data Ownership

- PostgreSQL is the authoritative system of record.
- Express owns core business data and business operations.
- FastAPI provides independent analytics processing.
- Analytics services must not maintain conflicting
  authoritative copies of business data.
- Project, milestone and task data support project health
  and delivery analytics.
- Task assignments support workload analytics.
- Activity events support cycle-time and productivity analytics.
- Status transition timestamps must be preserved.
- Analytics requests must be authenticated and tenant-scoped.
- Derived analytics results may be cached where appropriate.
- Large activity exports must support streaming processing.


## 20. Database Entity Inventory

| No. | Entity | Ownership |
|---|---|---|
| 1 | User | Platform |
| 2 | Organization | Tenant root |
| 3 | Membership | Tenant |
| 4 | Invitation | Tenant |
| 5 | Team | Tenant |
| 6 | TeamMember | Tenant |
| 7 | Project | Tenant |
| 8 | Milestone | Tenant |
| 9 | Task | Tenant |
| 10 | Comment | Tenant |
| 11 | Attachment | Tenant |
| 12 | ActivityEvent | Tenant |
| 13 | AuditEvent | Platform or Tenant |
| 14 | RefreshToken | User |
| 15 | ProjectMember | Tenant |
| 16 | WorkflowRule | Tenant |
| 17 | Notification | Tenant |
| 18 | OutboxEvent | Tenant |
| 19 | IdempotencyRecord | Tenant |


## 21. Database Design Implementation Status

### 21.1 Completed Database Design

- Normalized relational database design.
- 19 application entities.
- 13 Prisma enums.
- Entity relationship diagram.
- Primary and foreign key definitions.
- Unique and CHECK constraints.
- Database indexing strategy.
- Tenant ownership and isolation strategy.
- Authentication and session data design.
- Activity and audit event design.
- Workflow and notification data design.
- Transactional outbox design.
- Request idempotency design.
- Optimistic concurrency design.
- Analytics data ownership.

### 21.2 Completed Database Implementation

- PostgreSQL 16 database infrastructure.
- Docker Compose development database.
- Separate Docker Compose test database.
- Persistent PostgreSQL volumes.
- Database container health checks.
- Prisma ORM 7.10.1 integration.
- PostgreSQL driver adapter integration.
- 19 implemented Prisma models.
- 13 implemented Prisma enums.
- Initial database migration.
- 19 application primary keys.
- 49 foreign key constraints.
- 36 CHECK constraints.
- 93 application database indexes.
- Tenant-aware composite foreign keys.
- Unique constraints and partial unique index.
- Referential action configuration.
- Development seed data.
- Seed execution safety guards.
- Repeatable seed execution without duplicate records.
- Database connection pooling.
- Connection and idle timeout configuration.
- Statement and lock timeout configuration.
- Database connectivity health checks.
- Application readiness endpoint.
- Graceful database disconnection.
- Database error mapping.
- Environment configuration validation.
- Development and test environment isolation.

### 21.3 Database Environment Configuration

| Property | Development | Testing |
|---|---|---|
| Database engine | PostgreSQL 16 | PostgreSQL 16 |
| Database name | worksphere | worksphere_test |
| Host | 127.0.0.1 | 127.0.0.1 |
| Host port | 5433 | 5434 |
| Container port | 5432 | 5432 |
| Schema | public | public |
| Environment file | .env | .env.test |
| Application tables | 19 | 19 |
| Container health | Healthy | Healthy |
| Migration status | Up to date | Up to date |

Development and testing databases use separate containers,
credentials, ports and persistent volumes.

Environment files containing credentials are excluded
from version control.

### 21.4 Database Migration Evidence

Initial migration:

`20261129113245_initial_schema`

Migration location:

`backend/prisma/migrations/20261129113245_initial_schema/migration.sql`

Verified database structure:

| Database object | Count |
|---|---:|
| Application tables | 19 |
| Prisma migration table | 1 |
| Total tables | 20 |
| Application primary keys | 19 |
| Total primary keys | 20 |
| Foreign keys | 49 |
| CHECK constraints | 36 |
| Application indexes | 93 |

The initial migration has been successfully applied
to both development and testing databases.

Prisma schema validation and migration status checks
passed in both environments.

Applied migrations must not be modified retrospectively.
Future schema changes must use new migrations.

### 21.5 Development Seed Data

| Table | Records |
|---|---:|
| users | 9 |
| organizations | 2 |
| memberships | 8 |
| invitations | 2 |
| teams | 4 |
| team_members | 8 |
| projects | 4 |
| project_members | 8 |
| milestones | 8 |
| tasks | 16 |
| comments | 8 |
| attachments | 0 |
| activity_events | 16 |
| audit_events | 4 |
| refresh_tokens | 0 |
| workflow_rules | 4 |
| notifications | 4 |
| outbox_events | 0 |
| idempotency_records | 0 |
| Total | 105 |

The development seed provides two independent
organizations for multi-tenant development and testing.

Seed execution is restricted to explicitly enabled
local development environments.

Repeated seed execution was verified to preserve
record counts without creating duplicate records.

Seed execution does not reset existing business data
or refresh every previously created record.

### 21.6 Database Integration Testing

Integration tests execute against an isolated
PostgreSQL test database.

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

All 163 database integration tests passed.

All 19 application tables in the test database
contained zero records after the final test run.

Development seed record counts remained unchanged.

### 21.7 Concurrency and Transaction Verification

The following database behaviours were verified:

- Successful transaction commits.
- Transaction rollback after explicit failures.
- Transaction rollback after constraint violations.
- Atomic task, activity and outbox persistence.
- Optimistic task version checking.
- Rejection of stale task versions.
- Prevention of conflicting concurrent task updates.
- Preservation of activity history.
- Duplicate activity event prevention.
- Duplicate outbox event prevention.
- Duplicate notification prevention.
- Tenant-scoped idempotency key uniqueness.
- Database usability after failed transactions.

Concurrency tests use test-local transactional operations
to verify the database design.

Production task services, authenticated API endpoints
and HTTP-level conflict handling require separate
implementation and verification.

### 21.8 Database Reliability Verification

| Configuration | Value |
|---|---:|
| Maximum connection pool size | 10 |
| Connection timeout | 5000 ms |
| Idle timeout | 30000 ms |
| Statement timeout | 5000 ms |
| Lock timeout | 2000 ms |

Observed timeout verification results:

| Test | Observed duration |
|---|---:|
| Statement timeout | 5022 ms |
| Lock timeout | 2027 ms |

Database integration tests verified:

- Cancellation of statements exceeding the timeout.
- Cancellation of competing lock acquisition.
- Lock release after transaction completion.
- Lock release after transaction rollback.
- Successful database operations after timeout failures.
- Mapping of supported database errors to application errors.

Database readiness was also verified during a local
database outage and subsequent recovery.

### 21.9 Database Error Handling

| Database condition | Application error code | HTTP status |
|---|---|---:|
| Duplicate resource | DUPLICATE_RESOURCE | 409 |
| Foreign key conflict | FOREIGN_KEY_CONFLICT | 409 |
| Constraint violation | DATABASE_CONSTRAINT_VIOLATION | 409 |
| Resource not found | RESOURCE_NOT_FOUND | 404 |
| Transaction conflict | TRANSACTION_CONFLICT | 409 |
| Database unavailable | DATABASE_UNAVAILABLE | 503 |
| Statement timeout | DATABASE_STATEMENT_TIMEOUT | 503 |
| Lock timeout | DATABASE_LOCK_TIMEOUT | 503 |
| Query cancelled | DATABASE_QUERY_CANCELLED | 503 |
| Lock unavailable | DATABASE_LOCK_UNAVAILABLE | 503 |

Supported Prisma errors and PostgreSQL SQLSTATE
errors are translated into application-level errors.

Unknown database errors are handled by the generic
application error middleware.

Internal database error details must not be exposed
to API consumers.

Timeout classification uses PostgreSQL error metadata
and English error message text.

Automatic transaction retries are not implemented
by the database error mapper.

### 21.10 Automated Testing Evidence

| Test suite | Passed |
|---|---:|
| Frontend tests | 40 |
| Backend unit and API tests | 210 |
| PostgreSQL integration tests | 163 |
| Total | 413 |

Backend unit test coverage:

| Metric | Coverage |
|---|---:|
| Statements | 100% |
| Branches | 100% |
| Functions | 100% |
| Lines | 100% |

Additional verification:

- Backend TypeScript type checking passed.
- Test TypeScript type checking passed.
- Backend production build passed.
- Prisma schema validation passed.
- Development migration status passed.
- Test migration status passed.
- Backend npm audit reported zero known vulnerabilities.

Verification date: 29 November 2026.

Coverage applies to the currently configured backend
source files and excludes generated Prisma code and
database integration tests.

These results do not represent complete application
coverage or completion of all assessment requirements.

### 21.11 Security Verification

- Development and test database ports are bound
  to the local loopback interface.
- Development and test environment files are ignored
  by Git and are not tracked.
- Test database connection identity is validated
  before integration tests execute.
- Seed execution is protected by environment guards.
- Tenant-aware foreign keys prevent tested
  cross-tenant relationships.
- Supported database errors are mapped to
  sanitized application errors.

Database-level tenant isolation does not replace
authenticated tenant resolution, role-based access
control or resource-level authorization.

Local development database credentials are not
intended for production deployment.

### 21.12 Pending Application and Production Implementation

The following capabilities remain pending:

- Authentication and authorization services.
- Organization and membership API services.
- Project and task API services.
- Production resource-level authorization.
- Production optimistic concurrency handling.
- HTTP-level stale version conflict responses.
- HTTP-level request idempotency and response replay.
- Concurrent idempotency request acquisition.
- Idempotency record expiration and cleanup.
- Invitation acceptance transactions.
- Refresh token rotation and reuse detection.
- Workflow execution services.
- Background job queue integration.
- Transactional outbox publishing.
- Automatic retry and backoff mechanisms.
- Dead-letter job processing.
- Worker restart recovery.
- External webhook deduplication.
- Restricted database runtime permissions.
- Separate production migration permissions.
- Production database backup and restore verification.
- Production monitoring and alerting.
- Database performance benchmarking.
- Production deployment verification.

### 21.13 Current Implementation Conclusion

The PostgreSQL database foundation, Prisma schema,
initial migration, development seed data, database
connectivity and planned database integration tests
have been implemented and verified.

The database provides the structural foundation for
multi-tenant project management, authentication,
workflow automation, notifications, auditing and
analytics.

Application-level business operations, production
security controls and deployment requirements remain
subject to their respective implementation stages.
