
import dotenv from "dotenv";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";

import {
  OrganizationRole,
  ProjectStatus,
  MilestoneStatus,
  TaskStatus,
  TaskPriority,
  InvitationStatus,
  AuditOutcome,
  WorkflowTriggerType,
  NotificationChannel,
  NotificationStatus,
} from "../src/generated/prisma/enums";

dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
});

// ------------------------------------------
// 1. Environment validation
// ------------------------------------------

const databaseUrl = process.env.DATABASE_URL;
const seedPassword = process.env.SEED_PASSWORD;

if (
  process.env.NODE_ENV !== "development" ||
  process.env.ALLOW_DATABASE_SEED !== "true"
) {
  throw new Error(
    "Database seeding is allowed only in explicitly enabled development environments."
  );
}

if (!databaseUrl) {
  throw new Error("DATABASE_URL is required.");
}

if (!seedPassword || seedPassword.length < 12) {
  throw new Error(
    "SEED_PASSWORD must contain at least 12 characters."
  );
}

const parsedUrl = new URL(databaseUrl);

if (
  !["localhost", "127.0.0.1"].includes(parsedUrl.hostname) ||
  parsedUrl.pathname !== "/worksphere"
) {
  throw new Error(
    "Seeding is restricted to the local WorkSphere database."
  );
}

// ------------------------------------------
// 2. Prisma client initialization
// ------------------------------------------

const adapter = new PrismaPg({
  connectionString: databaseUrl,
});

const prisma = new PrismaClient({
  adapter,
});

// ------------------------------------------
// 3. Helper functions
// ------------------------------------------

// Stable UUIDs prevent duplicate seed records.
function seedId(key: string): string {
  const hash = createHash("sha256")
    .update(`worksphere-development-seed:${key}`)
    .digest("hex");

  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `8${hash.slice(13, 16)}`,
    `a${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

function dateAfter(days: number): Date {
  const date = new Date();

  date.setUTCDate(date.getUTCDate() + days);
  date.setUTCHours(0, 0, 0, 0);

  return date;
}

// ------------------------------------------
// 4. Seed configuration
// ------------------------------------------

const organizations = [
  {
    slug: "seed-alpha",
    name: "Alpha Technologies",
  },
  {
    slug: "seed-beta",
    name: "Beta Solutions",
  },
];

const roles = [
  {
    key: "owner",
    name: "Organization Owner",
    role: OrganizationRole.ORGANIZATION_OWNER,
  },
  {
    key: "manager",
    name: "Project Manager",
    role: OrganizationRole.PROJECT_MANAGER,
  },
  {
    key: "member",
    name: "Team Member",
    role: OrganizationRole.TEAM_MEMBER,
  },
  {
    key: "auditor",
    name: "Auditor",
    role: OrganizationRole.AUDITOR,
  },
];

// ------------------------------------------
// 5. Main seed function
// ------------------------------------------

async function main() {
  console.log("Starting WorkSphere database seed...");

  const now = new Date();

  const passwordHash = await argon2.hash(
    seedPassword!,
    {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    }
  );

  await prisma.$transaction(
    async (tx) => {
      // ------------------------------------
      // 5.1 Platform administrator
      // ------------------------------------

      await tx.user.upsert({
        where: {
          id: seedId("platform-admin"),
        },
        update: {},
        create: {
          id: seedId("platform-admin"),
          name: "Platform Administrator",
          email: "admin@worksphere.example",
          passwordHash,
          isPlatformAdmin: true,
          isActive: true,
          emailVerifiedAt: now,
        },
      });

      // ------------------------------------
      // 5.2 Organizations
      // ------------------------------------

      for (const config of organizations) {
        const prefix = config.slug;

        const organization = await tx.organization.upsert({
          where: {
            id: seedId(prefix),
          },
          update: {},
          create: {
            id: seedId(prefix),
            name: config.name,
            slug: prefix,
            description: "Synthetic development organization",
            isActive: true,
          },
        });

        const organizationId = organization.id;

        // ----------------------------------
        // 5.3 Users and memberships
        // ----------------------------------

        for (const roleConfig of roles) {
          const user = await tx.user.upsert({
            where: {
              id: seedId(`${prefix}-${roleConfig.key}-user`),
            },
            update: {},
            create: {
              id: seedId(`${prefix}-${roleConfig.key}-user`),
              name: `${config.name} ${roleConfig.name}`,
              email:
                `${roleConfig.key}@${prefix}.example`,
              passwordHash,
              isActive: true,
              emailVerifiedAt: now,
            },
          });

          await tx.membership.upsert({
            where: {
              id: seedId(
                `${prefix}-${roleConfig.key}-membership`
              ),
            },
            update: {},
            create: {
              id: seedId(
                `${prefix}-${roleConfig.key}-membership`
              ),
              organizationId,
              userId: user.id,
              role: roleConfig.role,
              isActive: true,
            },
          });
        }

        const ownerId = seedId(
          `${prefix}-owner-membership`
        );

        const managerId = seedId(
          `${prefix}-manager-membership`
        );

        const memberId = seedId(
          `${prefix}-member-membership`
        );

        // ----------------------------------
        // 5.4 Invitation
        // ----------------------------------

        await tx.invitation.upsert({
          where: {
            id: seedId(`${prefix}-invitation`),
          },
          update: {},
          create: {
            id: seedId(`${prefix}-invitation`),
            organizationId,
            invitedByMembershipId: ownerId,
            email: `invitee@${prefix}.example`,
            role: OrganizationRole.TEAM_MEMBER,
            tokenHash: createHash("sha256")
              .update(randomBytes(32))
              .digest("hex"),
            status: InvitationStatus.PENDING,
            expiresAt: dateAfter(7),
          },
        });

        // ----------------------------------
        // 5.5 Teams and projects
        // ----------------------------------

        for (let p = 1; p <= 2; p++) {
          const projectKey = `${prefix}-project-${p}`;

          const team = await tx.team.upsert({
            where: {
              id: seedId(`${prefix}-team-${p}`),
            },
            update: {},
            create: {
              id: seedId(`${prefix}-team-${p}`),
              organizationId,
              name: p === 1
                ? "Engineering"
                : "Operations",
              description: "Development seed team",
            },
          });

          // Team memberships

          for (const membershipId of [
            managerId,
            memberId,
          ]) {
            const id = seedId(
              `${team.id}-${membershipId}`
            );

            await tx.teamMember.upsert({
              where: { id },
              update: {},
              create: {
                id,
                organizationId,
                teamId: team.id,
                membershipId,
              },
            });
          }

          // Project

          const project = await tx.project.upsert({
            where: {
              id: seedId(projectKey),
            },
            update: {},
            create: {
              id: seedId(projectKey),
              organizationId,
              teamId: team.id,
              managerMembershipId: managerId,
              createdByMembershipId: ownerId,
              name: p === 1
                ? "Platform Development"
                : "Workflow Automation",
              key: `PRJ-${p}`,
              description: "Synthetic development project",
              status: ProjectStatus.IN_PROGRESS,
              startDate: dateAfter(-7),
              dueDate: dateAfter(60),
            },
          });

          // Project memberships

          for (const membershipId of [
            managerId,
            memberId,
          ]) {
            const id = seedId(
              `${project.id}-${membershipId}`
            );

            await tx.projectMember.upsert({
              where: { id },
              update: {},
              create: {
                id,
                organizationId,
                projectId: project.id,
                membershipId,
              },
            });
          }

          // --------------------------------
          // 5.6 Milestones
          // --------------------------------

          for (let m = 1; m <= 2; m++) {
            const id = seedId(
              `${projectKey}-milestone-${m}`
            );

            await tx.milestone.upsert({
              where: { id },
              update: {},
              create: {
                id,
                organizationId,
                projectId: project.id,
                createdByMembershipId: managerId,
                name: `Milestone ${m}`,
                status: m === 1
                  ? MilestoneStatus.IN_PROGRESS
                  : MilestoneStatus.PENDING,
                startDate: dateAfter(-3),
                dueDate: dateAfter(m * 20),
              },
            });
          }

          // --------------------------------
          // 5.7 Tasks and subtasks
          // --------------------------------

          const taskTitles = [
            "Design application architecture",
            "Implement core business module",
            "Write automated tests",
            "Prepare technical documentation",
          ];

          const taskStatuses = [
            TaskStatus.IN_PROGRESS,
            TaskStatus.TODO,
            TaskStatus.IN_REVIEW,
            TaskStatus.COMPLETED,
          ] as const;

          for (let t = 1; t <= 4; t++) {
            const taskId = seedId(
              `${projectKey}-task-${t}`
            );

            const status = taskStatuses[t - 1]!;

            const task = await tx.task.upsert({
              where: {
                id: taskId,
              },
              update: {},
              create: {
                id: taskId,
                organizationId,
                projectId: project.id,
                milestoneId: seedId(
                  `${projectKey}-milestone-${t <= 2 ? 1 : 2}`
                ),
                parentTaskId: t === 2
                  ? seedId(`${projectKey}-task-1`)
                  : null,
                assigneeMembershipId: memberId,
                createdByMembershipId: managerId,
                title: taskTitles[t - 1]!,
                description: "Synthetic development task",
                status,
                priority: t === 1
                  ? TaskPriority.HIGH
                  : TaskPriority.MEDIUM,
                startDate: dateAfter(-2),
                dueDate: dateAfter(t * 3),
                completedAt:
                  status === TaskStatus.COMPLETED
                    ? now
                    : null,
                version: 1,
              },
            });

            // ------------------------------
            // 5.8 Comments
            // ------------------------------

            if (t <= 2) {
              const commentId = seedId(
                `${taskId}-comment`
              );

              await tx.comment.upsert({
                where: {
                  id: commentId,
                },
                update: {},
                create: {
                  id: commentId,
                  organizationId,
                  taskId: task.id,
                  authorMembershipId: memberId,
                  content:
                    "Initial development discussion.",
                },
              });
            }

            // ------------------------------
            // 5.9 Activity history
            // ------------------------------

            const activityId = seedId(
              `${taskId}-activity`
            );

            await tx.activityEvent.upsert({
              where: {
                id: activityId,
              },
              update: {},
              create: {
                id: activityId,
                organizationId,
                projectId: project.id,
                taskId: task.id,
                actorMembershipId: managerId,
                eventType: "TASK_CREATED",
                entityType: "TASK",
                entityId: task.id,
                eventKey: `seed-task-created-${task.id}`,
                newData: {
                  title: task.title,
                  status: task.status,
                },
                metadata: {
                  source: "development-seed",
                },
              },
            });
          }

          // --------------------------------
          // 5.10 Audit event
          // --------------------------------

          const auditId = seedId(
            `${projectKey}-audit`
          );

          await tx.auditEvent.upsert({
            where: {
              id: auditId,
            },
            update: {},
            create: {
              id: auditId,
              organizationId,
              actorUserId: seedId(
                `${prefix}-owner-user`
              ),
              actorMembershipId: ownerId,
              action: "PROJECT_CREATED",
              resourceType: "PROJECT",
              resourceId: project.id,
              outcome: AuditOutcome.SUCCESS,
              requestId: `seed-${projectKey}`,
              metadata: {
                source: "development-seed",
              },
            },
          });

          // --------------------------------
          // 5.11 Workflow rule
          // --------------------------------

          const workflowId = seedId(
            `${projectKey}-workflow`
          );

          await tx.workflowRule.upsert({
            where: {
              id: workflowId,
            },
            update: {},
            create: {
              id: workflowId,
              organizationId,
              projectId: project.id,
              createdByMembershipId: managerId,
              name: "Task completion notification",
              description:
                "Example development workflow",
              triggerType:
                WorkflowTriggerType.TASK_COMPLETED,
              conditions: {
                status: "COMPLETED",
              },
              actions: [
                {
                  type: "SEND_NOTIFICATION",
                  channel: "IN_APP",
                  recipient: "PROJECT_MANAGER",
                },
              ],
              isActive: false,
              version: 1,
            },
          });

          // --------------------------------
          // 5.12 Notification
          // --------------------------------

          const notificationId = seedId(
            `${projectKey}-notification`
          );

          await tx.notification.upsert({
            where: {
              id: notificationId,
            },
            update: {},
            create: {
              id: notificationId,
              organizationId,
              recipientMembershipId: memberId,
              activityEventId: seedId(
                `${seedId(`${projectKey}-task-1`)}-activity`
              ),
              type: "TASK_ASSIGNED",
              channel: NotificationChannel.IN_APP,
              title: "New task assigned",
              message:
                "A development task has been assigned to you.",
              deduplicationKey:
                `seed-notification-${project.id}`,
              status: NotificationStatus.SENT,
              sentAt: now,
            },
          });
        }

        console.log(
          `Prepared organization: ${config.name}`
        );
      }
    },
    {
      maxWait: 10000,
      timeout: 120000,
    }
  );

  // ----------------------------------------
  // 6. Verify database record counts
  // ----------------------------------------

  const counts = {
    users: await prisma.user.count(),
    organizations: await prisma.organization.count(),
    memberships: await prisma.membership.count(),
    invitations: await prisma.invitation.count(),
    teams: await prisma.team.count(),
    teamMembers: await prisma.teamMember.count(),
    projects: await prisma.project.count(),
    projectMembers: await prisma.projectMember.count(),
    milestones: await prisma.milestone.count(),
    tasks: await prisma.task.count(),
    comments: await prisma.comment.count(),
    attachments: await prisma.attachment.count(),
    activityEvents: await prisma.activityEvent.count(),
    auditEvents: await prisma.auditEvent.count(),
    refreshTokens: await prisma.refreshToken.count(),
    workflowRules: await prisma.workflowRule.count(),
    notifications: await prisma.notification.count(),
    outboxEvents: await prisma.outboxEvent.count(),
    idempotencyRecords:
      await prisma.idempotencyRecord.count(),
  };

  console.table(counts);

  console.log(
    "Total records:",
    Object.values(counts).reduce(
      (total, count) => total + count,
      0
    )
  );

  console.log("Database seed completed successfully.");
}

// ------------------------------------------
// 7. Execution and cleanup
// ------------------------------------------

main()
  .catch((error: unknown) => {
    console.error("Database seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
