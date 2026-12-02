import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  AuthUserCredentials,
} from "../src/modules/auth/types/auth-repository.types";

import {
  findUserByEmail,
} from "../src/modules/auth/repositories/user.repository";

import {
  hashPassword,
  verifyPassword,
  needsPasswordRehash,
} from "../src/modules/auth/utils/password.util";

/**
 * Mock database repository.
 */
vi.mock(
  "../src/modules/auth/repositories/user.repository",
  () => ({
    findUserByEmail: vi.fn(),
  })
);

/**
 * Mock password security utilities.
 */
vi.mock(
  "../src/modules/auth/utils/password.util",
  () => ({
    hashPassword: vi.fn(),
    verifyPassword: vi.fn(),
    needsPasswordRehash: vi.fn(),
  })
);

const mockFindUserByEmail =
  vi.mocked(findUserByEmail);

const mockHashPassword =
  vi.mocked(hashPassword);

const mockVerifyPassword =
  vi.mocked(verifyPassword);

const mockNeedsPasswordRehash =
  vi.mocked(needsPasswordRehash);

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const EMAIL =
  "user@worksphere.example";

const PASSWORD =
  "WorkSphere-Test-Password@123";

const USER_PASSWORD_HASH =
  "$argon2id$mock-user-password-hash";

const DUMMY_PASSWORD_HASH =
  "$argon2id$mock-dummy-password-hash";

const VALID_INPUT = {
  email: EMAIL,
  password: PASSWORD,
};

const INVALID_CREDENTIALS_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
  message: "Invalid authentication credentials",
};

const INVALID_INPUT_ERROR = {
  statusCode: 400,
  code: "INVALID_LOGIN_INPUT",
};

/**
 * Creates an isolated user fixture.
 */
function createUser(
  overrides: Partial<AuthUserCredentials> = {}
): AuthUserCredentials {
  return {
    id: USER_ID,
    name: "WorkSphere Test User",
    email: EMAIL,
    passwordHash: USER_PASSWORD_HASH,
    isActive: true,
    isPlatformAdmin: false,
    emailVerifiedAt: new Date(
      "2026-01-01T00:00:00.000Z"
    ),
    ...overrides,
  };
}

/**
 * Reload the credential service to reset
 * its module-level dummy hash cache.
 */
async function loadCredentialService() {
  return import(
    "../src/modules/auth/services/credential.service"
  );
}

describe("Authentication Credential Service", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.resetAllMocks();

    mockHashPassword.mockResolvedValue(
      DUMMY_PASSWORD_HASH
    );

    mockFindUserByEmail.mockResolvedValue(
      createUser()
    );

    mockVerifyPassword.mockResolvedValue(true);

    mockNeedsPasswordRehash.mockReturnValue(
      false
    );
  });

  /**
   * Category 1:
   * Dummy password hash initialization.
   */
  describe("initializeCredentialVerification", () => {
    it("should initialize a dummy password hash", async () => {
      const {
        initializeCredentialVerification,
      } = await loadCredentialService();

      const result =
        await initializeCredentialVerification();

      expect(result).toBe(
        DUMMY_PASSWORD_HASH
      );

      expect(
        mockHashPassword
      ).toHaveBeenCalledTimes(1);
    });

    it("should generate a cryptographically formatted dummy password", async () => {
      const {
        initializeCredentialVerification,
      } = await loadCredentialService();

      await initializeCredentialVerification();

      expect(
        mockHashPassword
      ).toHaveBeenCalledWith(
        expect.stringMatching(
          /^[0-9a-f]{64}$/
        )
      );
    });

    it("should reuse the initialized dummy hash", async () => {
      const {
        initializeCredentialVerification,
      } = await loadCredentialService();

      const first =
        await initializeCredentialVerification();

      const second =
        await initializeCredentialVerification();

      expect(first).toBe(second);

      expect(
        mockHashPassword
      ).toHaveBeenCalledTimes(1);
    });

    it("should initialize only once during concurrent requests", async () => {
      const {
        initializeCredentialVerification,
      } = await loadCredentialService();

      const results = await Promise.all([
        initializeCredentialVerification(),
        initializeCredentialVerification(),
        initializeCredentialVerification(),
      ]);

      expect(results).toEqual([
        DUMMY_PASSWORD_HASH,
        DUMMY_PASSWORD_HASH,
        DUMMY_PASSWORD_HASH,
      ]);

      expect(
        mockHashPassword
      ).toHaveBeenCalledTimes(1);
    });

    it("should allow initialization retry after hashing failure", async () => {
      const {
        initializeCredentialVerification,
      } = await loadCredentialService();

      const failure = new Error(
        "Dummy hash initialization failed"
      );

      mockHashPassword
        .mockRejectedValueOnce(failure)
        .mockResolvedValueOnce(
          DUMMY_PASSWORD_HASH
        );

      await expect(
        initializeCredentialVerification()
      ).rejects.toBe(failure);

      await expect(
        initializeCredentialVerification()
      ).resolves.toBe(DUMMY_PASSWORD_HASH);

      expect(
        mockHashPassword
      ).toHaveBeenCalledTimes(2);
    });
  });

  /**
   * Category 2:
   * Successful credential verification.
   */
  describe("successful credential verification", () => {
    it("should verify valid user credentials", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      const user = createUser();

      mockFindUserByEmail.mockResolvedValue(
        user
      );

      const result =
        await verifyCredentials(VALID_INPUT);

      expect(result).toEqual({
        user,
      });

      expect(
        mockFindUserByEmail
      ).toHaveBeenCalledWith(EMAIL);

      expect(
        mockVerifyPassword
      ).toHaveBeenCalledWith(
        PASSWORD,
        USER_PASSWORD_HASH
      );
    });

    it("should normalize email before repository lookup", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      await verifyCredentials({
        email: `  ${EMAIL.toUpperCase()}  `,
        password: PASSWORD,
      });

      expect(
        mockFindUserByEmail
      ).toHaveBeenCalledWith(EMAIL);
    });

    it("should preserve password whitespace", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      const password = "  test password  ";

      await verifyCredentials({
        email: EMAIL,
        password,
      });

      expect(
        mockVerifyPassword
      ).toHaveBeenCalledWith(
        password,
        USER_PASSWORD_HASH
      );
    });

    it("should support active platform administrators", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        createUser({
          isPlatformAdmin: true,
        })
      );

      const result =
        await verifyCredentials(VALID_INPUT);

      expect(
        result.user.isPlatformAdmin
      ).toBe(true);
    });

    it("should support active users without verified email", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        createUser({
          emailVerifiedAt: null,
        })
      );

      const result =
        await verifyCredentials(VALID_INPUT);

      expect(
        result.user.emailVerifiedAt
      ).toBeNull();
    });
  });

  /**
   * Category 3:
   * Invalid credential handling.
   */
  describe("invalid credential handling", () => {
    it("should reject an incorrect password", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockVerifyPassword.mockResolvedValue(
        false
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );
    });

    it("should reject an unknown user using dummy hash verification", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        null
      );

      mockVerifyPassword.mockResolvedValue(
        false
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expect(
        mockVerifyPassword
      ).toHaveBeenCalledWith(
        PASSWORD,
        DUMMY_PASSWORD_HASH
      );
    });

    it("should reject an unknown user even when dummy verification succeeds", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        null
      );

      mockVerifyPassword.mockResolvedValue(
        true
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );
    });

    it("should reject an inactive user with a correct password", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        createUser({
          isActive: false,
        })
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expect(
        mockVerifyPassword
      ).toHaveBeenCalledWith(
        PASSWORD,
        USER_PASSWORD_HASH
      );
    });

    it("should reject an inactive user with an incorrect password", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockFindUserByEmail.mockResolvedValue(
        createUser({
          isActive: false,
        })
      );

      mockVerifyPassword.mockResolvedValue(
        false
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );
    });

    it("should not expose passwords or hashes in authentication errors", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      mockVerifyPassword.mockResolvedValue(
        false
      );

      const error =
        await verifyCredentials(VALID_INPUT)
          .then(
            () => {
              throw new Error(
                "Expected authentication failure"
              );
            },
            (reason: unknown) => reason
          );

      expect(error).toMatchObject(
        INVALID_CREDENTIALS_ERROR
      );

      expect(String(error)).not.toContain(
        PASSWORD
      );

      expect(String(error)).not.toContain(
        USER_PASSWORD_HASH
      );

      expect(String(error)).not.toContain(
        DUMMY_PASSWORD_HASH
      );
    });
  });

  /**
   * Category 4:
   * Input validation.
   */
  describe("credential input validation", () => {
    it.each([
      [
        "invalid email",
        {
          email: "invalid-email",
          password: PASSWORD,
        },
      ],
      [
        "empty password",
        {
          email: EMAIL,
          password: "",
        },
      ],
      [
        "missing password",
        {
          email: EMAIL,
        },
      ],
      [
        "unexpected admin flag",
        {
          ...VALID_INPUT,
          isPlatformAdmin: true,
        },
      ],
    ])("should reject %s before dependency calls", async (
      _label,
      input
    ) => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      await expect(
        verifyCredentials(input)
      ).rejects.toMatchObject(
        INVALID_INPUT_ERROR
      );

      expect(
        mockFindUserByEmail
      ).not.toHaveBeenCalled();

      expect(
        mockVerifyPassword
      ).not.toHaveBeenCalled();

      expect(
        mockHashPassword
      ).not.toHaveBeenCalled();
    });
  });

  /**
   * Category 5:
   * Dependency failure handling.
   */
  describe("dependency failure handling", () => {
    it("should propagate dummy hash initialization failure", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      const failure = new Error(
        "Password hashing unavailable"
      );

      mockHashPassword.mockRejectedValue(
        failure
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockFindUserByEmail
      ).not.toHaveBeenCalled();

      expect(
        mockVerifyPassword
      ).not.toHaveBeenCalled();
    });

    it("should propagate repository failures", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      const failure = new Error(
        "Database unavailable"
      );

      mockFindUserByEmail.mockRejectedValue(
        failure
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toBe(failure);

      expect(
        mockVerifyPassword
      ).not.toHaveBeenCalled();
    });

    it("should propagate password verification failures", async () => {
      const {
        verifyCredentials,
      } = await loadCredentialService();

      const failure = new Error(
        "Password verification unavailable"
      );

      mockVerifyPassword.mockRejectedValue(
        failure
      );

      await expect(
        verifyCredentials(VALID_INPUT)
      ).rejects.toBe(failure);
    });
  });

  /**
   * Category 6:
   * Password rehash detection.
   */
  describe("shouldRehashCredentials", () => {
    it("should return false for an up-to-date password hash", async () => {
      const {
        shouldRehashCredentials,
      } = await loadCredentialService();

      mockNeedsPasswordRehash.mockReturnValue(
        false
      );

      const result =
        shouldRehashCredentials({
          user: createUser(),
        });

      expect(result).toBe(false);

      expect(
        mockNeedsPasswordRehash
      ).toHaveBeenCalledWith(
        USER_PASSWORD_HASH
      );
    });

    it("should return true for an outdated password hash", async () => {
      const {
        shouldRehashCredentials,
      } = await loadCredentialService();

      mockNeedsPasswordRehash.mockReturnValue(
        true
      );

      const result =
        shouldRehashCredentials({
          user: createUser(),
        });

      expect(result).toBe(true);
    });

    it("should propagate password rehash detection failures", async () => {
      const {
        shouldRehashCredentials,
      } = await loadCredentialService();

      const failure = new Error(
        "Password rehash check failed"
      );

      mockNeedsPasswordRehash.mockImplementation(
        () => {
          throw failure;
        }
      );

      expect(() =>
        shouldRehashCredentials({
          user: createUser(),
        })
      ).toThrow(failure);
    });
  });
});