import { createHash } from "node:crypto";
import type {
  Prisma,
} from "../../generated/prisma/client";
import { AppError } from "../../errors/AppError";
import type {
  TenantContext,
} from "../../modules/authorization/types/tenant-context.types";
interface IdempotencyInput {
  key: string;
  operation: string;
  payload: unknown;
  responseStatus: number;
}
export async function executeIdempotent(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  input: IdempotencyInput,
  operation: () => Promise<Prisma.InputJsonObject>
) {
  const requestHash = createHash("sha256")
    .update(JSON.stringify(input.payload))
    .digest("hex");
  const scope = {
    organizationId: tenant.organizationId,
    actorMembershipId: tenant.membershipId,
    operation: input.operation,
    idempotencyKey: input.key,
  };
  const existing = await tx.idempotencyRecord.findUnique({
    where: {
      organizationId_actorMembershipId_operation_idempotencyKey:
        scope,
    },
  });
  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw new AppError(
        "Idempotency key already used for another request",
        409,
        "IDEMPOTENCY_KEY_CONFLICT"
      );
    }
    if (existing.expiresAt <= new Date()) {
      throw new AppError(
        "Idempotency key expired. Use a new key.",
        409,
        "IDEMPOTENCY_KEY_EXPIRED"
      );
    }
    if (
      existing.status === "COMPLETED" &&
      existing.responseBody !== null &&
      existing.responseStatus !== null
    ) {
      return {
        status: existing.responseStatus,
        data: existing.responseBody,
        replayed: true,
      };
    }
    throw new AppError(
      "Request already in progress",
      409,
      "REQUEST_IN_PROGRESS"
    );
  }
  const record = await tx.idempotencyRecord.create({
    data: {
      ...scope,
      requestHash,
      status: "PROCESSING",
      expiresAt: new Date(
        Date.now() + 24 * 60 * 60 * 1000
      ),
    },
  });
  const data = await operation();
  await tx.idempotencyRecord.update({
    where: { id: record.id },
    data: {
      status: "COMPLETED",
      responseStatus: input.responseStatus,
      responseBody: data,
      lockedUntil: null,
    },
  });
  return {
    status: input.responseStatus,
    data,
    replayed: false,
  };
}
