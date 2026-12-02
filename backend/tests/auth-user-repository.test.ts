import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// ==========================================
// Mock Prisma Database Client
// ==========================================

const databaseMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
}));

vi.mock("../src/config/database", () => ({
  prisma: databaseMock,
}));

// ==========================================
// Repository Imports
// ==========================================

import {
  findUserByEmail,
  findUserById,
  findActiveUserById,
  updatePasswordHash,
} from "../src/modules/auth/repositories/user.repository";

import {
  AUTH_USER_SELECT,
  AUTH_USER_CREDENTIALS_SELECT,
} from "../src/modules/auth/types/auth-repository.types";

import type {
  AuthRepositoryClient,
  AuthUser,
  AuthUserCredentials,
  UpdatePasswordHashInput,
} from "../src/modules/auth/types/auth-repository.types";

// ==========================================
// Test Fixtures
// ==========================================

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const USER_EMAIL = "test@worksphere.example";

const CURRENT_PASSWORD_HASH = "current-password-hash";

const NEW_PASSWORD_HASH = "new-password-hash";

const activeUser: AuthUser = {
  id: USER_ID,
  name: "Test User",
  email: USER_EMAIL,
  isPlatformAdmin: false,
  isActive: true,
  emailVerifiedAt: new Date(
    "2026-01-01T00:00:00.000Z"
  ),
};

const inactiveUser: AuthUser = {
  ...activeUser,
  isActive: false,
};

const userCredentials: AuthUserCredentials = {
  ...activeUser,
  passwordHash: CURRENT_PASSWORD_HASH,
};

const passwordUpdateInput: UpdatePasswordHashInput = {
  userId: USER_ID,
  currentPasswordHash: CURRENT_PASSWORD_HASH,
  newPasswordHash: NEW_PASSWORD_HASH,
};

// ==========================================
// User Repository Tests
// ==========================================

describe("Authentication User Repository", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // ========================================
  // findUserByEmail
  // ========================================

  describe("findUserByEmail", () => {
    it("should return credentials for an existing user", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        userCredentials
      );

      const result = await findUserByEmail(USER_EMAIL);

      expect(result).toEqual(userCredentials);
    });

    it("should query the user using the exact email", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        userCredentials
      );

      await findUserByEmail(USER_EMAIL);

      expect(
        databaseMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          email: USER_EMAIL,
        },
        select: AUTH_USER_CREDENTIALS_SELECT,
      });
    });

    it("should return null when the user does not exist", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        null
      );

      const result = await findUserByEmail(
        "missing@worksphere.example"
      );

      expect(result).toBeNull();
    });

    it("should not normalize the email inside the repository", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        null
      );

      const email = "TEST@worksphere.example";

      await findUserByEmail(email);

      expect(
        databaseMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          email,
        },
        select: AUTH_USER_CREDENTIALS_SELECT,
      });
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database unavailable");

      databaseMock.user.findUnique.mockRejectedValue(
        error
      );

      await expect(
        findUserByEmail(USER_EMAIL)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // findUserById
  // ========================================

  describe("findUserById", () => {
    it("should return an existing user", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      const result = await findUserById(USER_ID);

      expect(result).toEqual(activeUser);
    });

    it("should query using the user ID and safe selection", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      await findUserById(USER_ID);

      expect(
        databaseMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
        },
        select: AUTH_USER_SELECT,
      });
    });

    it("should exclude passwordHash from the selected fields", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      const result = await findUserById(USER_ID);

      expect(AUTH_USER_SELECT).not.toHaveProperty(
        "passwordHash"
      );

      expect(result).not.toHaveProperty(
        "passwordHash"
      );
    });

    it("should return inactive users when queried by ID", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        inactiveUser
      );

      const result = await findUserById(USER_ID);

      expect(result).toEqual(inactiveUser);
      expect(result?.isActive).toBe(false);
    });

    it("should return null when the user does not exist", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        null
      );

      const result = await findUserById(USER_ID);

      expect(result).toBeNull();
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database unavailable");

      databaseMock.user.findUnique.mockRejectedValue(
        error
      );

      await expect(
        findUserById(USER_ID)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // findActiveUserById
  // ========================================

  describe("findActiveUserById", () => {
    it("should return an active user", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      const result = await findActiveUserById(USER_ID);

      expect(result).toEqual(activeUser);
      expect(result?.isActive).toBe(true);
    });

    it("should enforce the active account filter", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      await findActiveUserById(USER_ID);

      expect(
        databaseMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
          isActive: true,
        },
        select: AUTH_USER_SELECT,
      });
    });

    it("should return null when the database finds no active user", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        null
      );

      const result = await findActiveUserById(USER_ID);

      expect(result).toBeNull();
    });

    it("should not request passwordHash", async () => {
      databaseMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      await findActiveUserById(USER_ID);

      expect(
        databaseMock.user.findUnique
      ).toHaveBeenCalledWith({
        where: {
          id: USER_ID,
          isActive: true,
        },
        select: AUTH_USER_SELECT,
      });

      expect(AUTH_USER_SELECT).not.toHaveProperty(
        "passwordHash"
      );
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database unavailable");

      databaseMock.user.findUnique.mockRejectedValue(
        error
      );

      await expect(
        findActiveUserById(USER_ID)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // updatePasswordHash
  // ========================================

  describe("updatePasswordHash", () => {
    it("should return true when exactly one user is updated", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 1,
      });

      const result = await updatePasswordHash(
        passwordUpdateInput
      );

      expect(result).toBe(true);
    });

    it("should use an atomic conditional password update", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 1,
      });

      await updatePasswordHash(passwordUpdateInput);

      expect(
        databaseMock.user.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
          passwordHash: CURRENT_PASSWORD_HASH,
          isActive: true,
        },
        data: {
          passwordHash: NEW_PASSWORD_HASH,
        },
      });
    });

    it("should return false when no user matches the update conditions", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 0,
      });

      const result = await updatePasswordHash(
        passwordUpdateInput
      );

      expect(result).toBe(false);
    });

    it("should return false for an unexpected multiple-row update count", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 2,
      });

      const result = await updatePasswordHash(
        passwordUpdateInput
      );

      expect(result).toBe(false);
    });

    it("should require the current password hash to match", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 0,
      });

      const result = await updatePasswordHash({
        ...passwordUpdateInput,
        currentPasswordHash: "outdated-password-hash",
      });

      expect(result).toBe(false);

      expect(
        databaseMock.user.updateMany
      ).toHaveBeenCalledWith({
        where: {
          id: USER_ID,
          passwordHash: "outdated-password-hash",
          isActive: true,
        },
        data: {
          passwordHash: NEW_PASSWORD_HASH,
        },
      });
    });

    it("should require an active account", async () => {
      databaseMock.user.updateMany.mockResolvedValue({
        count: 0,
      });

      const result = await updatePasswordHash(
        passwordUpdateInput
      );

      expect(result).toBe(false);

      expect(
        databaseMock.user.updateMany
      ).toHaveBeenCalledWith({
        where: {
          id: USER_ID,
          passwordHash: CURRENT_PASSWORD_HASH,
          isActive: true,
        },
        data: {
          passwordHash: NEW_PASSWORD_HASH,
        },
      });
    });

    it("should propagate database errors", async () => {
      const error = new Error("Database unavailable");

      databaseMock.user.updateMany.mockRejectedValue(
        error
      );

      await expect(
        updatePasswordHash(passwordUpdateInput)
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // Injected Transaction Client
  // ========================================

  describe("Injected repository client", () => {
    function createMockTransaction() {
      const transactionMock = {
        user: {
          findUnique: vi.fn(),
          updateMany: vi.fn(),
        },
      };

      return {
        transactionMock,
        client:
          transactionMock as unknown as AuthRepositoryClient,
      };
    }

    it("should use the supplied client for email lookup", async () => {
      const { transactionMock, client } =
        createMockTransaction();

      transactionMock.user.findUnique.mockResolvedValue(
        userCredentials
      );

      const result = await findUserByEmail(
        USER_EMAIL,
        client
      );

      expect(result).toEqual(userCredentials);

      expect(
        transactionMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          email: USER_EMAIL,
        },
        select: AUTH_USER_CREDENTIALS_SELECT,
      });

      expect(
        databaseMock.user.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should use the supplied client for user ID lookup", async () => {
      const { transactionMock, client } =
        createMockTransaction();

      transactionMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      const result = await findUserById(
        USER_ID,
        client
      );

      expect(result).toEqual(activeUser);

      expect(
        transactionMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
        },
        select: AUTH_USER_SELECT,
      });

      expect(
        databaseMock.user.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should use the supplied client for active user lookup", async () => {
      const { transactionMock, client } =
        createMockTransaction();

      transactionMock.user.findUnique.mockResolvedValue(
        activeUser
      );

      const result = await findActiveUserById(
        USER_ID,
        client
      );

      expect(result).toEqual(activeUser);

      expect(
        transactionMock.user.findUnique
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
          isActive: true,
        },
        select: AUTH_USER_SELECT,
      });

      expect(
        databaseMock.user.findUnique
      ).not.toHaveBeenCalled();
    });

    it("should use the supplied client for password updates", async () => {
      const { transactionMock, client } =
        createMockTransaction();

      transactionMock.user.updateMany.mockResolvedValue({
        count: 1,
      });

      const result = await updatePasswordHash(
        passwordUpdateInput,
        client
      );

      expect(result).toBe(true);

      expect(
        transactionMock.user.updateMany
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          id: USER_ID,
          passwordHash: CURRENT_PASSWORD_HASH,
          isActive: true,
        },
        data: {
          passwordHash: NEW_PASSWORD_HASH,
        },
      });

      expect(
        databaseMock.user.updateMany
      ).not.toHaveBeenCalled();
    });
  });

  // ========================================
  // Field Selection Security
  // ========================================

  describe("Repository field selection", () => {
    it("should expose only the expected safe user fields", () => {
      expect(AUTH_USER_SELECT).toEqual({
        id: true,
        name: true,
        email: true,
        isPlatformAdmin: true,
        isActive: true,
        emailVerifiedAt: true,
      });
    });

    it("should include passwordHash in credential selection", () => {
      expect(AUTH_USER_CREDENTIALS_SELECT).toEqual({
        ...AUTH_USER_SELECT,
        passwordHash: true,
      });
    });
  });
});