import type {
  Prisma,
} from "../../generated/prisma/client";
import type {
  TenantContext,
} from "../../modules/authorization/types/tenant-context.types";
interface AuditInput {
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Prisma.InputJsonObject;
}
export async function recordAuditEvent(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  input: AuditInput
): Promise<void> {
  await tx.auditEvent.create({
    data: {
      organizationId: tenant.organizationId,
      actorUserId: tenant.userId,
      actorMembershipId: tenant.membershipId,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      outcome: "SUCCESS",
      ...(input.metadata !== undefined
        ? { metadata: input.metadata }
        : {}),
    },
  });
}
