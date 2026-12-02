import { randomUUID } from "node:crypto";

import {
  beforeAll,
  afterAll,
  describe,
  expect,
  it,
} from "vitest";

import {
  prisma,
  connectTestDatabase,
  disconnectTestDatabase,
} from "./helpers/database.helper";

import {
  createCommittedAuthUserFixture,
  cleanupAuthUserFixture,
  withCommittedAuthUserFixture,
} from "./helpers/auth-service-fixtures.helper";

import {
  createAuthTokenFixture,
} from "./helpers/auth-fixtures.helper";

import {
  initializeCredentialVerification,
  verifyCredentials,
  shouldRehashCredentials,
} from "../../src/modules/auth/services/credential.service";

import {
  hashPassword,
  verifyPassword,
} from "../../src/modules/auth/utils/password.util";

// ==========================================
// 1. Integration Test Configuration
// ==========================================

const INVALID_CREDENTIALS_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
};

describe(
  "Authentication Credential Service Integration Tests",
  () => {
    beforeAll(async () => {
      await connectTestDatabase();

      await initializeCredentialVerification();
    });

    afterAll(async () => {
      await disconnectTestDatabase();
    });

    // ==========================================
    // 2. Valid Credential Verification
    // ==========================================

    describe("Valid credential verification", () => {
      it("should verify valid user credentials", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );

            expect(result.user.email).toBe(
              fixture.user.email
            );

            expect(result.user.isActive).toBe(true);
          }
        );
      });

      it("should normalize uppercase email addresses", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: fixture.user.email.toUpperCase(),
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          }
        );
      });

      it("should normalize surrounding email whitespace", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: `  ${fixture.user.email}  `,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          }
        );
      });

      it("should preserve password whitespace", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );

            await expect(
              verifyCredentials({
                email: fixture.user.email,
                password: fixture.password.trim(),
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );
          },
          {
            password: "  WorkSphere@123  ",
          }
        );
      });

      it("should verify Unicode passwords", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          },
          {
            password: "WorkSphere@पासवर्ड🔐123",
          }
        );
      });

      it("should preserve platform administrator information", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const result = await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            expect(
              result.user.isPlatformAdmin
            ).toBe(true);
          },
          {
            isPlatformAdmin: true,
          }
        );
      });
    });

    // ==========================================
    // 3. Invalid Credential Rejection
    // ==========================================

    describe("Invalid credential rejection", () => {
      it("should reject an incorrect password", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await expect(
              verifyCredentials({
                email: fixture.user.email,
                password: "IncorrectPassword@123",
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );
          }
        );
      });

      it("should reject an unknown email address", async () => {
        await expect(
          verifyCredentials({
            email: `unknown-${randomUUID()}@worksphere.example`,
            password: "UnknownPassword@123",
          })
        ).rejects.toMatchObject(
          INVALID_CREDENTIALS_ERROR
        );
      });

      it("should reject inactive user accounts", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await expect(
              verifyCredentials({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );
          },
          {
            isActive: false,
          }
        );
      });

      it("should reject malformed login input", async () => {
        await expect(
          verifyCredentials({
            email: "invalid-email",
            password: "WorkSphere@123",
          })
        ).rejects.toMatchObject({
          statusCode: 400,
          code: "INVALID_LOGIN_INPUT",
        });
      });

      it("should reject an outdated password after a password change", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const newPassword =
              "UpdatedWorkSphere@456";

            const newPasswordHash =
              await hashPassword(newPassword);

            await prisma.user.update({
              where: {
                id: fixture.user.id,
              },
              data: {
                passwordHash: newPasswordHash,
              },
            });

            await expect(
              verifyCredentials({
                email: fixture.user.email,
                password: fixture.password,
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            const result = await verifyCredentials({
              email: fixture.user.email,
              password: newPassword,
            });

            expect(result.user.id).toBe(
              fixture.user.id
            );
          }
        );
      });
    });

    // ==========================================
    // 4. Password and Session Integrity
    // ==========================================

    describe("Password and session integrity", () => {
      it("should preserve the stored Argon2id password hash", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            const storedUser =
              await prisma.user.findUniqueOrThrow({
                where: {
                  id: fixture.user.id,
                },
              });

            expect(storedUser.passwordHash).toBe(
              fixture.passwordHash
            );

            expect(storedUser.passwordHash).not.toBe(
              fixture.password
            );

            expect(
              storedUser.passwordHash.startsWith(
                "$argon2id$"
              )
            ).toBe(true);

            expect(
              await verifyPassword(
                fixture.password,
                storedUser.passwordHash
              )
            ).toBe(true);
          }
        );
      });

      it("should not create sessions during credential verification", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const beforeCount =
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              });

            expect(beforeCount).toBe(0);

            await verifyCredentials({
              email: fixture.user.email,
              password: fixture.password,
            });

            await expect(
              verifyCredentials({
                email: fixture.user.email,
                password: "IncorrectPassword@123",
              })
            ).rejects.toMatchObject(
              INVALID_CREDENTIALS_ERROR
            );

            const afterCount =
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              });

            expect(afterCount).toBe(0);
          }
        );
      });

      it("should not require rehashing a password using the current policy", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const credentials =
              await verifyCredentials({
                email: fixture.user.email,
                password: fixture.password,
              });

            expect(
              shouldRehashCredentials(credentials)
            ).toBe(false);
          }
        );
      });
    });

    // ==========================================
    // 5. Fixture Lifecycle and Cleanup
    // ==========================================

    describe("Fixture lifecycle and cleanup", () => {
      it("should create a committed user without refresh tokens", async () => {
        await withCommittedAuthUserFixture(
          async (fixture) => {
            const storedUser =
              await prisma.user.findUnique({
                where: {
                  id: fixture.user.id,
                },
              });

            expect(storedUser).not.toBeNull();

            expect(
              await prisma.refreshToken.count({
                where: {
                  userId: fixture.user.id,
                },
              })
            ).toBe(0);
          }
        );
      });

      it("should remove the fixture user and associated sessions", async () => {
        const userId =
          await withCommittedAuthUserFixture(
            async (fixture) => {
              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

              expect(
                await prisma.refreshToken.count({
                  where: {
                    userId: fixture.user.id,
                  },
                })
              ).toBe(2);

              return fixture.user.id;
            }
          );

        expect(
          await prisma.user.findUnique({
            where: {
              id: userId,
            },
          })
        ).toBeNull();

        expect(
          await prisma.refreshToken.count({
            where: {
              userId,
            },
          })
        ).toBe(0);
      });

      it("should clean up fixture data when a callback fails", async () => {
        const expectedError = new Error(
          "Intentional fixture callback failure"
        );

        let userId: string | undefined;

        await expect(
          withCommittedAuthUserFixture(
            async (fixture) => {
              userId = fixture.user.id;

              await createAuthTokenFixture(
                prisma,
                fixture.user.id
              );

              throw expectedError;
            }
          )
        ).rejects.toBe(expectedError);

        if (!userId) {
          throw new Error(
            "Fixture user was not created."
          );
        }

        expect(
          await prisma.user.findUnique({
            where: {
              id: userId,
            },
          })
        ).toBeNull();

        expect(
          await prisma.refreshToken.count({
            where: {
              userId,
            },
          })
        ).toBe(0);
      });

      it("should support repeated fixture cleanup", async () => {
        const fixture =
          await createCommittedAuthUserFixture();

        try {
          await cleanupAuthUserFixture(fixture);

          await expect(
            cleanupAuthUserFixture(fixture)
          ).resolves.toBeUndefined();

          expect(
            await prisma.user.findUnique({
              where: {
                id: fixture.user.id,
              },
            })
          ).toBeNull();
        } finally {
          await cleanupAuthUserFixture(fixture);
        }
      });
    });
  }
);