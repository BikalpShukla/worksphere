
# WorkSphere - Concurrency and Idempotency Evidence

## 1. Overview

WorkSphere uses PostgreSQL transactions, optimistic
concurrency control, tenant-aware constraints and
idempotency mechanisms to maintain data consistency
during concurrent operations and repeated requests.

This document records the verified database-level
implementation and its current limitations.

## 2. Problem Statement

Concurrent users and repeated requests may introduce
the following consistency problems:

- Silent overwriting of task updates.
- Lost task status changes.
- Inconsistent activity history.
- Partial database updates.
- Duplicate activity events.
- Duplicate outbox events.
- Duplicate notification records.
- Repeated execution of business operations.
- Invalid cross-tenant relationships.
- Database lock contention.

The database design provides mechanisms to prevent
or detect these problems.

## 3. Concurrency Control Strategy

WorkSphere uses optimistic concurrency control for
task updates.

Each task contains a version field.

| Property | Value |
|---|---|
| Entity | Task |
| Field | version |
| Data type | Integer |
| Initial value | 1 |
| Minimum valid value | 1 |
| Update strategy | Atomic increment |

An update must provide the expected task version.

The database operation succeeds only when the
current task version matches the expected version.

A successful update increments the version.

A stale update must be rejected instead of silently
overwriting a previously committed change.

## 4. Concurrent Update Scenario

Consider a task with the following initial state:

| Property | Initial value |
|---|---|
| Status | TODO |
| Version | 1 |

Two users or requests attempt to update the same
task using version 1.

| Request | Expected version | Requested status |
|---|---:|---|
| Request A | 1 | IN_PROGRESS |
| Request B | 1 | BLOCKED |

One request successfully updates the task.

The other request encounters a version conflict.

For example, if Request A succeeds:

| Property | Final value |
|---|---|
| Status | IN_PROGRESS |
| Version | 2 |

Request B must refresh the task state before
attempting another update.

Either competing request may succeed depending
on transaction scheduling.

The implementation does not guarantee which
request wins.

## 5. Optimistic Concurrency Flow

```mermaid
flowchart TD
    A[Receive task update] --> B[Validate expected version]
    B --> C[Begin database transaction]
    C --> D[Find task by ID tenant and version]
    D --> E{Matching task found?}
    E -->|No| F[Reject operation]
    E -->|Yes| G[Conditional task update]
    G --> H{Exactly one row updated?}
    H -->|No| F
    H -->|Yes| I[Increment task version]
    I --> J[Create activity event]
    J --> K[Create outbox event]
    K --> L[Create notification record]
    L --> M[Commit transaction]
    F --> N[Rollback transaction]
    M --> O[Return updated task]
    N --> P[Return version conflict]
```

This flow represents the database operation
verified by the concurrency integration tests.

Production authentication, authorization and
HTTP request handling remain separate concerns.

## 6. Conditional Database Update

The integration tests use a conditional update
based on task identity, tenant identity and version.

The following example illustrates the central
update mechanism:

```typescript
const result = await tx.task.updateMany({
    where: {
        id: taskId,
        organizationId,
        version: expectedVersion,
    },
    data: {
        status: newStatus,
        version: {
            increment: 1,
        },
    },
});

if (result.count !== 1) {
    throw new Error("Task version conflict");
}
```

The conditional update prevents a stale request
from overwriting a previously committed update.

This example illustrates the mechanism rather
than representing a complete production service.

The production API is expected to distinguish
missing resources, unauthorized access and
stale version conflicts.

## 7. Transaction Boundaries

Related database operations must execute within
a single transaction.

The verified concurrent task update transaction
includes:

1. Validate the expected task version.
2. Update the task conditionally.
3. Increment the task version.
4. Create the activity event.
5. Create the outbox event.
6. Create the notification record.
7. Commit the transaction.

If any required operation fails, the transaction
must roll back.

This prevents partial persistence of related
business records.

The notification record created by the test
does not represent external notification delivery.

## 8. Activity History Preservation

ActivityEvent records preserve information about
business changes.

Relevant fields include:

- organizationId.
- projectId.
- taskId.
- actorMembershipId.
- eventType.
- entityType.
- entityId.
- eventKey.
- previousData.
- newData.

For a successful task status update:

```json
{
    "previousData": {
        "status": "TODO",
        "version": 1
    },
    "newData": {
        "status": "IN_PROGRESS",
        "version": 2
    }
}
```

The activity event records the successful
database state transition.

A rejected stale update must not create an
additional successful activity record.

Activity creation participates in the same
transaction as the task update.

## 9. Transactional Outbox Strategy

OutboxEvent stores business events for later
asynchronous processing.

Relevant fields include:

- organizationId.
- eventKey.
- eventType.
- aggregateType.
- aggregateId.
- payload.
- status.
- attempts.
- maxAttempts.
- availableAt.
- lockedAt.
- lockedBy.
- processedAt.
- lastError.

The outbox event is persisted in the same
transaction as the associated business change.

This provides a durable database record of
the event requiring asynchronous processing.

The following capabilities remain pending:

- Outbox polling and publishing.
- Background queue integration.
- Worker processing.
- Retry scheduling.
- Dead-letter processing.
- Worker restart recovery.

Outbox persistence alone does not guarantee
exactly-once external event delivery.

## 10. Request Idempotency Strategy

IdempotencyRecord provides persistent storage
for identifying repeated business requests.

Relevant fields include:

- organizationId.
- actorMembershipId.
- operation.
- idempotencyKey.
- requestHash.
- status.
- responseStatus.
- responseBody.
- lockedUntil.
- expiresAt.

The database enforces uniqueness across:

```text
organizationId
actorMembershipId
operation
idempotencyKey
```

This prevents duplicate idempotency records
within the same tenant, actor and operation scope.

The same key may be used independently by
different tenants, actors or operations.

## 11. Request Hash Validation

The requestHash field supports identification
of requests that reuse the same idempotency key
with different request content.

The integration tests use SHA-256 hashing
for representative request payloads.

Example:

```typescript
import { createHash } from "node:crypto";

const requestHash = createHash("sha256")
    .update(payload)
    .digest("hex");
```

The production service must define a consistent
request canonicalization strategy.

When an existing key is reused, the service
must compare the stored request hash with
the incoming request hash.

Database uniqueness prevents duplicate records
but does not independently perform request
hash comparison or HTTP response replay.

## 12. Idempotency Record Lifecycle

The database supports the following states:

| Status | Intended meaning |
|---|---|
| PROCESSING | Request processing has started |
| COMPLETED | Request completed successfully |
| FAILED | Request processing failed |

The integration tests verify creation of
processing records and persistence of
completed response information.

Production lifecycle management must define:

- Atomic request acquisition.
- Concurrent request handling.
- Processing lock expiration.
- Failed request recovery.
- Response replay.
- Expired record cleanup.

These lifecycle operations are not yet
implemented as production request middleware.

## 13. Event and Notification Deduplication

The database enforces the following uniqueness
scopes:

| Entity | Unique scope |
|---|---|
| ActivityEvent | organizationId and eventKey |
| OutboxEvent | organizationId and eventKey |
| Notification | organizationId, recipientMembershipId, channel and deduplicationKey |
| IdempotencyRecord | organizationId, actorMembershipId, operation and idempotencyKey |

These constraints prevent duplicate records
within their respective scopes.

A stable event identifier can correlate
activity events, outbox events and notification
records.

Different notification recipients and channels
may legitimately use the same deduplication key.

Database deduplication does not independently
prevent duplicate external email delivery.

## 14. Transaction Integration Test Evidence

Test file:

`backend/tests/integration/transaction.test.ts`

| Test scenario | Result |
|---|---|
| Successful transaction commit | Passed |
| Explicit failure rollback | Passed |
| Unique constraint failure rollback | Passed |
| Foreign key failure rollback | Passed |
| Atomic task, activity and outbox persistence | Passed |
| Rollback of related database changes | Passed |
| Duplicate outbox event rollback | Passed |
| Successful retry after rollback | Passed |

Total: 8 passed.

These tests establish database transaction
atomicity and recovery after failed operations.

## 15. Concurrent Task Update Test Evidence

Test file:

`backend/tests/integration/concurrent-task-update.test.ts`

| Test scenario | Result |
|---|---|
| Successful version-controlled update | Passed |
| Stale version rejection | Passed |
| Two competing updates | Passed |
| Five competing updates | Passed |
| Activity history preservation | Passed |
| Duplicate related event prevention | Passed |
| Successful update after version refresh | Passed |
| Rollback after duplicate activity event | Passed |

Total: 8 passed.

### 15.1 Two Competing Updates

| Metric | Verified result |
|---|---:|
| Competing operations | 2 |
| Successful operations | 1 |
| Version conflicts | 1 |

### 15.2 Five Competing Updates

| Metric | Verified result |
|---|---:|
| Competing operations | 5 |
| Successful operations | 1 |
| Version conflicts | 4 |

### 15.3 Duplicate Event Prevention

For competing updates using the same event key:

| Database record | Verified count |
|---|---:|
| ActivityEvent | 1 |
| OutboxEvent | 1 |
| Notification | 1 |

### 15.4 Recovery After Version Conflict

A rejected operation can refresh the task
version and submit a new valid update.

The test verifies that a subsequent successful
update preserves the additional activity,
outbox and notification records.

### 15.5 Rollback After Duplicate Activity Event

When a task update attempts to create a
duplicate activity event, the unique constraint
rejects the operation.

The transaction rolls back the task status
and version changes.

Previously committed records remain unchanged.

## 16. Idempotency Integration Test Evidence

Test file:

`backend/tests/integration/idempotency.test.ts`

| No. | Test scenario | Result |
|---:|---|---|
| 1 | Valid idempotency record creation | Passed |
| 2 | Duplicate key rejection | Passed |
| 3 | Duplicate key with different request hash | Passed |
| 4 | Same key across different operations | Passed |
| 5 | Same key across different tenants | Passed |
| 6 | Completed response persistence | Passed |
| 7 | Duplicate activity event rejection | Passed |
| 8 | Same activity key across tenants | Passed |
| 9 | Duplicate outbox event rejection | Passed |
| 10 | Same outbox key across tenants | Passed |
| 11 | Duplicate notification rejection | Passed |
| 12 | Same notification key across channels | Passed |
| 13 | Same notification key across tenants | Passed |
| 14 | Same notification key across recipients | Passed |
| 15 | Same idempotency key across actors | Passed |
| 16 | Shared event correlation key | Passed |

Total: 16 passed.

These tests verify database uniqueness,
tenant-aware scoping and response persistence.

## 17. Database Timeout and Recovery Evidence

The database connection layer configures:

| Setting | Value |
|---|---:|
| Statement timeout | 5000 ms |
| Lock timeout | 2000 ms |

Actual PostgreSQL integration tests verify:

- Long-running statement cancellation.
- Competing lock acquisition cancellation.
- Lock release after commit.
- Lock release after rollback.
- Database recovery after timeout failures.

Observed verification durations:

| Operation | Duration |
|---|---:|
| Statement timeout | 5022 ms |
| Lock timeout | 2027 ms |

Supported timeout errors are mapped to
controlled application errors.

| Error code | HTTP status property |
|---|---:|
| DATABASE_STATEMENT_TIMEOUT | 503 |
| DATABASE_LOCK_TIMEOUT | 503 |
| TRANSACTION_CONFLICT | 409 |

Automatic transaction retries are not
implemented by the database error mapper.

## 18. Reproduce Verification

Start the isolated test database from the
repository root:

```powershell
docker compose -f compose.test.yaml up -d postgres-test

docker compose -f compose.test.yaml ps
```

From the backend directory:

```powershell
npm run db:generate

npm run db:test:validate

npm run db:test:migrate

npm run db:test:status
```

Execute transaction tests:

```powershell
npm run test:integration -- tests/integration/transaction.test.ts
```

Execute concurrent task update tests:

```powershell
npm run test:integration -- tests/integration/concurrent-task-update.test.ts
```

Execute idempotency tests:

```powershell
npm run test:integration -- tests/integration/idempotency.test.ts
```

Execute database timeout tests:

```powershell
npm run test:integration -- tests/integration/database-timeout.test.ts
```

Execute database error mapping tests:

```powershell
npm run test:integration -- tests/integration/database-error-mapping.test.ts
```

Execute the complete integration suite:

```powershell
npm run test:integration
```

## 19. Assessment Evidence Summary

| Evidence category | Passed tests |
|---|---:|
| Transaction management | 8 |
| Concurrent task updates | 8 |
| Idempotency and deduplication | 16 |
| Database timeouts | 10 |
| Database error mapping | 10 |
| Relevant integration tests | 52 |
| Complete database integration suite | 163 |

Verification date: 29 November 2026.

The 52 relevant tests are included within
the complete 163-test integration suite.

They are not additional tests.

The database foundation demonstrates:

- Conditional version-controlled updates.
- Rejection of stale updates.
- Transaction atomicity.
- Activity history preservation.
- Duplicate event prevention.
- Duplicate notification record prevention.
- Tenant-scoped idempotency constraints.
- Database timeout recovery.

## 20. Known Limitations

The current implementation verifies the
database mechanisms using real PostgreSQL
integration tests.

The concurrent update operation is implemented
within the test suite and is not yet exposed
through a production task service.

Competing operations are executed concurrently,
but the tests do not guarantee that every
operation reaches the database at exactly
the same instant.

The following production capabilities remain
pending:

- Authenticated task update endpoints.
- Resource-level authorization.
- Production optimistic concurrency services.
- HTTP 409 responses for stale task versions.
- Atomic idempotency request acquisition.
- Request hash canonicalization and comparison.
- HTTP response replay.
- Idempotency expiration and cleanup.
- Automatic safe transaction retries.
- Outbox event publishing.
- Background job processing.
- Retry backoff.
- Dead-letter handling.
- Worker restart recovery.
- External notification delivery deduplication.
- Complete end-to-end concurrency testing.

Database uniqueness and transactions provide
the foundation for these capabilities but do
not independently establish their completion.

## 21. Related Documentation

- [Database Design](database-design.md)
- [Database Entity Relationship Diagram](database-erd.md)
- [Database Setup and Migration Guide](database-setup.md)
- [Database Testing](database-testing.md)

The integration test source files and actual
database migration remain the authoritative
implementation evidence.
