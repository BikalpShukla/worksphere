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
  $transaction: vi.fn(),
}));

vi.mock("../src/config/database", () => ({
  prisma: databaseMock,
}));

// ==========================================
// Transaction Utility Imports
// ==========================================

import {
  AUTH_TRANSACTION_CONFIG,
  withAuthTransaction,
  lockAuthUser,
  withUserAuthTransaction,
} from "../src/modules/auth/utils/auth-transaction.util";

import type {
  AuthTransactionClient,
  LockedAuthUser,
} from "../src/modules/auth/utils/auth-transaction.util";

// ==========================================
// Test Fixtures
// ==========================================

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const OTHER_USER_ID =
  "22222222-2222-4222-8222-222222222222";

const activeUser: LockedAuthUser = {
  id: USER_ID,
  isActive: true,
};

const inactiveUser: LockedAuthUser = {
  id: USER_ID,
  isActive: false,
};

const transactionMock = {
  $queryRaw: vi.fn(),
};

const transactionClient =
  transactionMock as unknown as AuthTransactionClient;

// ==========================================
// Authentication Transaction Tests
// ==========================================

describe("Authentication Transaction Utility", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    databaseMock.$transaction.mockImplementation(
      async (
        callback: (
          transaction: AuthTransactionClient
        ) => Promise<unknown>
      ) => {
        return callback(transactionClient);
      }
    );
  });

  // ========================================
  // 1. Transaction Configuration
  // ========================================

  describe("AUTH_TRANSACTION_CONFIG", () => {
    it("should define the expected transaction configuration", () => {
      expect(AUTH_TRANSACTION_CONFIG).toEqual({
        maxWait: 5000,
        timeout: 10000,
        isolationLevel: "ReadCommitted",
      });
    });

    it("should keep transaction configuration immutable", () => {
      expect(
        Object.isFrozen(AUTH_TRANSACTION_CONFIG)
      ).toBe(true);
    });

    it("should use a positive transaction acquisition timeout", () => {
      expect(
        AUTH_TRANSACTION_CONFIG.maxWait
      ).toBeGreaterThan(0);
    });

    it("should use a positive transaction execution timeout", () => {
      expect(
        AUTH_TRANSACTION_CONFIG.timeout
      ).toBeGreaterThan(0);
    });

    it("should use ReadCommitted isolation", () => {
      expect(
        AUTH_TRANSACTION_CONFIG.isolationLevel
      ).toBe("ReadCommitted");
    });
  });

  // ========================================
  // 2. Execute Authentication Transaction
  // ========================================

  describe("withAuthTransaction", () => {
    it("should execute the supplied callback", async () => {
      const callback = vi
        .fn()
        .mockResolvedValue("success");

      await withAuthTransaction(callback);

      expect(callback).toHaveBeenCalledOnce();
    });

    it("should forward the transaction client", async () => {
      const callback = vi
        .fn()
        .mockResolvedValue("success");

      await withAuthTransaction(callback);

      expect(
        callback
      ).toHaveBeenCalledExactlyOnceWith(
        transactionClient
      );
    });

    it("should return the callback result", async () => {
      const expectedResult = {
        success: true,
        userId: USER_ID,
      };

      const result = await withAuthTransaction(
        async () => expectedResult
      );

      expect(result).toEqual(expectedResult);
    });

    it("should preserve a null callback result", async () => {
      const result = await withAuthTransaction(
        async () => null
      );

      expect(result).toBeNull();
    });

    it("should preserve a false callback result", async () => {
      const result = await withAuthTransaction(
        async () => false
      );

      expect(result).toBe(false);
    });

    it("should preserve an undefined callback result", async () => {
      const result = await withAuthTransaction(
        async () => undefined
      );

      expect(result).toBeUndefined();
    });

    it("should apply the expected Prisma transaction options", async () => {
      await withAuthTransaction(
        async () => "success"
      );

      expect(
        databaseMock.$transaction
      ).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        {
          maxWait: 5000,
          timeout: 10000,
          isolationLevel: "ReadCommitted",
        }
      );
    });

    it("should propagate callback errors", async () => {
      const error = new Error(
        "Authentication operation failed"
      );

      await expect(
        withAuthTransaction(async () => {
          throw error;
        })
      ).rejects.toBe(error);
    });

    it("should propagate transaction acquisition errors", async () => {
      const error = new Error(
        "Transaction acquisition failed"
      );

      databaseMock.$transaction.mockRejectedValue(
        error
      );

      const callback = vi.fn();

      await expect(
        withAuthTransaction(callback)
      ).rejects.toBe(error);

      expect(callback).not.toHaveBeenCalled();
    });

    it("should not automatically retry a failed transaction", async () => {
      const error = new Error(
        "Transaction conflict"
      );

      databaseMock.$transaction.mockRejectedValue(
        error
      );

      await expect(
        withAuthTransaction(
          async () => "success"
        )
      ).rejects.toBe(error);

      expect(
        databaseMock.$transaction
      ).toHaveBeenCalledOnce();
    });
  });

  // ========================================
  // 3. Acquire Authentication User Lock
  // ========================================

  describe("lockAuthUser", () => {
    it("should return the locked active user", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const result = await lockAuthUser(
        USER_ID,
        transactionClient
      );

      expect(result).toEqual(activeUser);
    });

    it("should return the locked inactive user", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        inactiveUser,
      ]);

      const result = await lockAuthUser(
        USER_ID,
        transactionClient
      );

      expect(result).toEqual(inactiveUser);
      expect(result?.isActive).toBe(false);
    });

    it("should return null when the user does not exist", async () => {
      transactionMock.$queryRaw.mockResolvedValue(
        []
      );

      const result = await lockAuthUser(
        USER_ID,
        transactionClient
      );

      expect(result).toBeNull();
    });

    it("should execute a single row-locking query", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      await lockAuthUser(
        USER_ID,
        transactionClient
      );

      expect(
        transactionMock.$queryRaw
      ).toHaveBeenCalledOnce();
    });

    it("should use a parameterized PostgreSQL FOR UPDATE query", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      await lockAuthUser(
        USER_ID,
        transactionClient
      );

      const call =
        transactionMock.$queryRaw.mock.calls[0];

      expect(call).toBeDefined();

      const [strings, parameter] = call!;

      expect(Array.isArray(strings)).toBe(true);

      const sql = (strings as string[])
        .join("?")
        .replace(/\s+/g, " ")
        .trim();

      expect(sql).toBe(
        'SELECT "id", "isActive" FROM "users" WHERE "id" = ?::uuid FOR UPDATE'
      );

      expect(parameter).toBe(USER_ID);

      expect(sql).not.toContain(USER_ID);

      expect(call).toHaveLength(2);
    });

    it("should bind the supplied user ID", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        {
          id: OTHER_USER_ID,
          isActive: true,
        },
      ]);

      await lockAuthUser(
        OTHER_USER_ID,
        transactionClient
      );

      expect(
        transactionMock.$queryRaw
      ).toHaveBeenCalledExactlyOnceWith(
        expect.any(Array),
        OTHER_USER_ID
      );
    });

    it("should propagate database query errors", async () => {
      const error = new Error(
        "Database query failed"
      );

      transactionMock.$queryRaw.mockRejectedValue(
        error
      );

      await expect(
        lockAuthUser(
          USER_ID,
          transactionClient
        )
      ).rejects.toBe(error);
    });

    it("should propagate database lock timeout errors", async () => {
      const error = Object.assign(
        new Error("Lock timeout"),
        {
          code: "55P03",
        }
      );

      transactionMock.$queryRaw.mockRejectedValue(
        error
      );

      await expect(
        lockAuthUser(
          USER_ID,
          transactionClient
        )
      ).rejects.toBe(error);
    });
  });

  // ========================================
  // 4. User-Scoped Authentication Transaction
  // ========================================

  describe("withUserAuthTransaction", () => {
    it("should acquire the user lock", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      await withUserAuthTransaction(
        USER_ID,
        async () => "success"
      );

      expect(
        transactionMock.$queryRaw
      ).toHaveBeenCalledExactlyOnceWith(
        expect.any(Array),
        USER_ID
      );
    });

    it("should execute the callback for an existing user", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const callback = vi
        .fn()
        .mockResolvedValue("success");

      await withUserAuthTransaction(
        USER_ID,
        callback
      );

      expect(callback).toHaveBeenCalledOnce();
    });

    it("should forward the transaction client and locked user", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const callback = vi
        .fn()
        .mockResolvedValue("success");

      await withUserAuthTransaction(
        USER_ID,
        callback
      );

      expect(
        callback
      ).toHaveBeenCalledExactlyOnceWith(
        transactionClient,
        activeUser
      );
    });

    it("should return the user-scoped callback result", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const expectedResult = {
        success: true,
        userId: USER_ID,
      };

      const result =
        await withUserAuthTransaction(
          USER_ID,
          async () => expectedResult
        );

      expect(result).toEqual(expectedResult);
    });

    it("should acquire the lock before executing business operations", async () => {
      const executionOrder: string[] = [];

      transactionMock.$queryRaw.mockImplementation(
        async () => {
          executionOrder.push("lock");

          return [activeUser];
        }
      );

      await withUserAuthTransaction(
        USER_ID,
        async () => {
          executionOrder.push("callback");

          return "success";
        }
      );

      expect(executionOrder).toEqual([
        "lock",
        "callback",
      ]);
    });

    it("should reject authentication when the user does not exist", async () => {
      transactionMock.$queryRaw.mockResolvedValue(
        []
      );

      const callback = vi.fn();

      await expect(
        withUserAuthTransaction(
          USER_ID,
          callback
        )
      ).rejects.toMatchObject({
        message:
          "Invalid authentication credentials",
        statusCode: 401,
        code:
          "INVALID_AUTHENTICATION_CREDENTIALS",
      });

      expect(callback).not.toHaveBeenCalled();
    });

    it("should forward inactive users for service-level validation", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        inactiveUser,
      ]);

      const callback = vi
        .fn()
        .mockResolvedValue("handled");

      const result =
        await withUserAuthTransaction(
          USER_ID,
          callback
        );

      expect(
        callback
      ).toHaveBeenCalledExactlyOnceWith(
        transactionClient,
        inactiveUser
      );

      expect(result).toBe("handled");
    });

    it("should propagate user lock acquisition failures", async () => {
      const error = new Error(
        "User lock acquisition failed"
      );

      transactionMock.$queryRaw.mockRejectedValue(
        error
      );

      const callback = vi.fn();

      await expect(
        withUserAuthTransaction(
          USER_ID,
          callback
        )
      ).rejects.toBe(error);

      expect(callback).not.toHaveBeenCalled();
    });

    it("should propagate business callback failures", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const error = new Error(
        "Business operation failed"
      );

      await expect(
        withUserAuthTransaction(
          USER_ID,
          async () => {
            throw error;
          }
        )
      ).rejects.toBe(error);
    });

    it("should propagate transaction initialization failures", async () => {
      const error = new Error(
        "Transaction initialization failed"
      );

      databaseMock.$transaction.mockRejectedValue(
        error
      );

      const callback = vi.fn();

      await expect(
        withUserAuthTransaction(
          USER_ID,
          callback
        )
      ).rejects.toBe(error);

      expect(
        transactionMock.$queryRaw
      ).not.toHaveBeenCalled();

      expect(callback).not.toHaveBeenCalled();
    });

    it("should use exactly one interactive transaction", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      await withUserAuthTransaction(
        USER_ID,
        async () => "success"
      );

      expect(
        databaseMock.$transaction
      ).toHaveBeenCalledOnce();
    });

    it("should preserve a discriminated failure result for commit handling", async () => {
      transactionMock.$queryRaw.mockResolvedValue([
        activeUser,
      ]);

      const failureResult = {
        success: false,
        reason: "TOKEN_REUSE",
      } as const;

      const result =
        await withUserAuthTransaction(
          USER_ID,
          async () => failureResult
        );

      expect(result).toEqual(failureResult);
    });
  });
});