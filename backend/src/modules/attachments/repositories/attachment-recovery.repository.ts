import { prisma } from "../../../config/database";
export function findRecoveryCandidates(
  cutoff: Date,
  afterId?: string
) {
  return prisma.attachment.findMany({
    where: {
      status: {
        in: ["PENDING", "FAILED", "DELETED"],
      },
      updatedAt: {
        lt: cutoff,
      },
      ...(afterId ? {
        id: { gt: afterId },
      } : {}),
    },
    include: {
      task: {
        select: {
          projectId: true,
        },
      },
    },
    orderBy: {
      id: "asc",
    },
    take: 100,
  });
}
export type RecoveryCandidate =
  Awaited<ReturnType<typeof findRecoveryCandidates>>[number];
export async function markStaleAttachmentFailed(
  item: RecoveryCandidate
): Promise<boolean> {
  const result = await prisma.attachment.updateMany({
    where: {
      id: item.id,
      organizationId: item.organizationId,
      status: "PENDING",
      updatedAt: item.updatedAt,
    },
    data: {
      status: "FAILED",
    },
  });
  return result.count === 1;
}
