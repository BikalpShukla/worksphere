import { prisma } from "../../../config/database";
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS =
  60 * 1000;
interface StoreVerificationTokenInput {
  email: string;
  tokenHash: string;
  expiresAt: Date;
  now: Date;
}
export async function storeEmailVerificationToken(
  input: StoreVerificationTokenInput
): Promise<boolean> {
  const cutoff = new Date(
    input.now.getTime() -
      EMAIL_VERIFICATION_RESEND_COOLDOWN_MS
  );
  const updated =
    await prisma.emailVerificationToken.updateMany({
      where: {
        email: input.email,
        consumedAt: null,
        updatedAt: {
          lte: cutoff,
        },
      },
      data: {
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        updatedAt: input.now,
      },
    });
  if (updated.count === 1) {
    return true;
  }
  const created =
    await prisma.emailVerificationToken.createMany({
      data: [
        {
          email: input.email,
          tokenHash: input.tokenHash,
          expiresAt: input.expiresAt,
          createdAt: input.now,
          updatedAt: input.now,
        },
      ],
      skipDuplicates: true,
    });
  return created.count === 1;
}
export async function findValidEmailVerificationToken(
  tokenHash: string,
  now = new Date()
) {
  return prisma.emailVerificationToken.findFirst({
    where: {
      tokenHash,
      consumedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    select: {
      id: true,
      email: true,
      tokenHash: true,
      expiresAt: true,
    },
  });
}
export async function invalidateEmailVerificationToken(
  email: string,
  tokenHash: string
): Promise<void> {
  await prisma.emailVerificationToken.deleteMany({
    where: {
      email,
      tokenHash,
      consumedAt: null,
    },
  });
}
interface CompleteEmailVerificationInput {
  tokenHash: string;
  name: string;
  passwordHash: string;
}
export async function completeEmailVerification(
  input: CompleteEmailVerificationInput
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const now = new Date();
    const verification =
      await tx.emailVerificationToken.findFirst({
        where: {
          tokenHash: input.tokenHash,
          consumedAt: null,
          expiresAt: {
            gt: now,
          },
        },
        select: {
          id: true,
          email: true,
        },
      });
    if (!verification) {
      return false;
    }
    const claimed =
      await tx.emailVerificationToken.updateMany({
        where: {
          id: verification.id,
          tokenHash: input.tokenHash,
          consumedAt: null,
          expiresAt: {
            gt: new Date(),
          },
        },
        data: {
          consumedAt: new Date(),
        },
      });
    if (claimed.count !== 1) {
      return false;
    }
    const created = await tx.user.createMany({
      data: [
        {
          name: input.name,
          email: verification.email,
          passwordHash: input.passwordHash,
          isPlatformAdmin: false,
          isActive: true,
          emailVerifiedAt: new Date(),
        },
      ],
      skipDuplicates: true,
    });
    return created.count === 1;
  });
}
