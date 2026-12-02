import {
  describe,
  expect,
  it,
} from "vitest";

import {
  validateLoginInput,
  validateRefreshSessionInput,
  validateLogoutInput,
  validateLogoutAllInput,
} from "../src/modules/auth/validations/auth.validation";

const USER_ID =
  "11111111-1111-4111-8111-111111111111";

const SESSION_ID =
  "22222222-2222-4222-8222-222222222222";

const VALID_EMAIL =
  "user@worksphere.example";

const VALID_PASSWORD =
  "WorkSphere-Test-Password@123";

const VALID_REFRESH_TOKEN =
  "a".repeat(64);

const LOGIN_ERROR = {
  statusCode: 400,
  code: "INVALID_LOGIN_INPUT",
};

const REFRESH_ERROR = {
  statusCode: 401,
  code: "INVALID_REFRESH_TOKEN",
};

const AUTHENTICATION_ERROR = {
  statusCode: 401,
  code: "INVALID_AUTHENTICATION_CREDENTIALS",
};

describe("Authentication Input Validation", () => {
  describe("validateLoginInput", () => {
    /**
     * Valid login credentials.
     */
    it("should accept valid login credentials", () => {
      const result = validateLoginInput({
        email: VALID_EMAIL,
        password: VALID_PASSWORD,
      });

      expect(result).toEqual({
        email: VALID_EMAIL,
        password: VALID_PASSWORD,
      });
    });

    it("should normalize uppercase email addresses", () => {
      const result = validateLoginInput({
        email: "USER@WORKSPHERE.EXAMPLE",
        password: VALID_PASSWORD,
      });

      expect(result.email).toBe(VALID_EMAIL);
    });

    it("should trim email whitespace", () => {
      const result = validateLoginInput({
        email: `  ${VALID_EMAIL}  `,
        password: VALID_PASSWORD,
      });

      expect(result.email).toBe(VALID_EMAIL);
    });

    it("should preserve password whitespace", () => {
      const password = "  secure password  ";

      const result = validateLoginInput({
        email: VALID_EMAIL,
        password,
      });

      expect(result.password).toBe(password);
    });

    it("should preserve password case", () => {
      const password = "AbCdEfGh";

      const result = validateLoginInput({
        email: VALID_EMAIL,
        password,
      });

      expect(result.password).toBe(password);
    });

    it("should accept Unicode passwords", () => {
      const password = "सुरक्षित-पासवर्ड";

      const result = validateLoginInput({
        email: VALID_EMAIL,
        password,
      });

      expect(result.password).toBe(password);
    });

    it("should accept a one-character login password", () => {
      const result = validateLoginInput({
        email: VALID_EMAIL,
        password: "a",
      });

      expect(result.password).toBe("a");
    });

    it("should accept a password containing exactly 1024 bytes", () => {
      const password = "a".repeat(1024);

      const result = validateLoginInput({
        email: VALID_EMAIL,
        password,
      });

      expect(result.password).toBe(password);
    });

    it("should accept a Unicode password containing exactly 1024 bytes", () => {
      const password = "😀".repeat(256);

      expect(
        Buffer.byteLength(password, "utf8")
      ).toBe(1024);

      const result = validateLoginInput({
        email: VALID_EMAIL,
        password,
      });

      expect(result.password).toBe(password);
    });

    /**
     * Invalid email addresses.
     */
    it.each([
      ["empty email", ""],
      ["whitespace email", "   "],
      ["missing domain", "user@"],
      ["missing local part", "@example.com"],
      ["missing at symbol", "user.example.com"],
      ["embedded whitespace", "user name@example.com"],
      ["multiple at symbols", "user@@example.com"],
      ["overlong email", `${"a".repeat(255)}@example.com`],
      ["numeric email", 123],
      ["null email", null],
      ["undefined email", undefined],
    ])("should reject %s", (_label, email) => {
      expect(() =>
        validateLoginInput({
          email,
          password: VALID_PASSWORD,
        })
      ).toThrow(
        expect.objectContaining(LOGIN_ERROR)
      );
    });

    /**
     * Invalid passwords.
     */
    it.each([
      ["empty password", ""],
      ["overlong ASCII password", "a".repeat(1025)],
      ["overlong Unicode password", "😀".repeat(257)],
      ["numeric password", 123456],
      ["boolean password", true],
      ["null password", null],
      ["undefined password", undefined],
      ["object password", {}],
      ["array password", ["password"]],
    ])("should reject %s", (_label, password) => {
      expect(() =>
        validateLoginInput({
          email: VALID_EMAIL,
          password,
        })
      ).toThrow(
        expect.objectContaining(LOGIN_ERROR)
      );
    });

    /**
     * Invalid request structures.
     */
    it.each([
      ["null input", null],
      ["undefined input", undefined],
      ["empty object", {}],
      ["array input", []],
      ["string input", "invalid"],
      ["numeric input", 123],
      [
        "missing email",
        { password: VALID_PASSWORD },
      ],
      [
        "missing password",
        { email: VALID_EMAIL },
      ],
      [
        "unexpected role",
        {
          email: VALID_EMAIL,
          password: VALID_PASSWORD,
          role: "PLATFORM_ADMIN",
        },
      ],
      [
        "unexpected user ID",
        {
          email: VALID_EMAIL,
          password: VALID_PASSWORD,
          userId: USER_ID,
        },
      ],
      [
        "unexpected admin flag",
        {
          email: VALID_EMAIL,
          password: VALID_PASSWORD,
          isPlatformAdmin: true,
        },
      ],
    ])("should reject %s", (_label, input) => {
      expect(() =>
        validateLoginInput(input)
      ).toThrow(
        expect.objectContaining(LOGIN_ERROR)
      );
    });

    it("should not expose password values in validation errors", () => {
      const sensitivePassword =
        "Sensitive-Password@123";

      expect(() =>
        validateLoginInput({
          email: "invalid-email",
          password: sensitivePassword,
        })
      ).toThrow("Invalid login input");

      try {
        validateLoginInput({
          email: "invalid-email",
          password: sensitivePassword,
        });
      } catch (error) {
        expect(String(error)).not.toContain(
          sensitivePassword
        );
      }
    });
  });

  describe("validateRefreshSessionInput", () => {
    it("should accept a valid refresh token", () => {
      const result = validateRefreshSessionInput({
        refreshToken: VALID_REFRESH_TOKEN,
      });

      expect(result).toEqual({
        refreshToken: VALID_REFRESH_TOKEN,
      });
    });

    it("should accept all lowercase hexadecimal characters", () => {
      const refreshToken =
        "0123456789abcdef".repeat(4);

      const result = validateRefreshSessionInput({
        refreshToken,
      });

      expect(result.refreshToken).toBe(
        refreshToken
      );
    });

    it.each([
      ["empty token", ""],
      ["short token", "a".repeat(63)],
      ["long token", "a".repeat(65)],
      ["uppercase token", "A".repeat(64)],
      ["non-hexadecimal token", "g".repeat(64)],
      ["leading whitespace", ` ${VALID_REFRESH_TOKEN}`],
      ["trailing whitespace", `${VALID_REFRESH_TOKEN} `],
      ["trailing newline", `${VALID_REFRESH_TOKEN}\n`],
      ["numeric token", 123456],
      ["null token", null],
      ["undefined token", undefined],
      ["object token", {}],
      ["array token", [VALID_REFRESH_TOKEN]],
    ])("should reject %s", (_label, refreshToken) => {
      expect(() =>
        validateRefreshSessionInput({
          refreshToken,
        })
      ).toThrow(
        expect.objectContaining(REFRESH_ERROR)
      );
    });

    it.each([
      ["null input", null],
      ["undefined input", undefined],
      ["empty object", {}],
      ["array input", []],
      ["string input", VALID_REFRESH_TOKEN],
      [
        "unexpected user ID",
        {
          refreshToken: VALID_REFRESH_TOKEN,
          userId: USER_ID,
        },
      ],
      [
        "unexpected session ID",
        {
          refreshToken: VALID_REFRESH_TOKEN,
          sessionId: SESSION_ID,
        },
      ],
    ])("should reject %s", (_label, input) => {
      expect(() =>
        validateRefreshSessionInput(input)
      ).toThrow(
        expect.objectContaining(REFRESH_ERROR)
      );
    });

    it("should not expose invalid refresh tokens in error messages", () => {
      const sensitiveToken =
        "sensitive-invalid-refresh-token";

      try {
        validateRefreshSessionInput({
          refreshToken: sensitiveToken,
        });
      } catch (error) {
        expect(String(error)).not.toContain(
          sensitiveToken
        );

        expect(error).toMatchObject(
          REFRESH_ERROR
        );
      }
    });
  });

  describe("validateLogoutInput", () => {
    it("should accept valid user and session identifiers", () => {
      const result = validateLogoutInput({
        userId: USER_ID,
        sessionId: SESSION_ID,
      });

      expect(result).toEqual({
        userId: USER_ID,
        sessionId: SESSION_ID,
      });
    });

    it.each([
      ["empty user ID", ""],
      ["invalid user UUID", "invalid-user"],
      ["numeric user ID", 123],
      ["null user ID", null],
      ["undefined user ID", undefined],
      ["whitespace user ID", ` ${USER_ID}`],
    ])("should reject %s", (_label, userId) => {
      expect(() =>
        validateLogoutInput({
          userId,
          sessionId: SESSION_ID,
        })
      ).toThrow(
        expect.objectContaining(
          AUTHENTICATION_ERROR
        )
      );
    });

    it.each([
      ["empty session ID", ""],
      ["invalid session UUID", "invalid-session"],
      ["numeric session ID", 123],
      ["null session ID", null],
      ["undefined session ID", undefined],
      ["whitespace session ID", `${SESSION_ID} `],
    ])("should reject %s", (_label, sessionId) => {
      expect(() =>
        validateLogoutInput({
          userId: USER_ID,
          sessionId,
        })
      ).toThrow(
        expect.objectContaining(
          AUTHENTICATION_ERROR
        )
      );
    });

    it.each([
      ["null input", null],
      ["undefined input", undefined],
      ["empty object", {}],
      ["array input", []],
      [
        "missing user ID",
        { sessionId: SESSION_ID },
      ],
      [
        "missing session ID",
        { userId: USER_ID },
      ],
      [
        "unexpected refresh token",
        {
          userId: USER_ID,
          sessionId: SESSION_ID,
          refreshToken: VALID_REFRESH_TOKEN,
        },
      ],
    ])("should reject %s", (_label, input) => {
      expect(() =>
        validateLogoutInput(input)
      ).toThrow(
        expect.objectContaining(
          AUTHENTICATION_ERROR
        )
      );
    });
  });

  describe("validateLogoutAllInput", () => {
    it("should accept a valid user identifier", () => {
      const result = validateLogoutAllInput({
        userId: USER_ID,
      });

      expect(result).toEqual({
        userId: USER_ID,
      });
    });

    it.each([
      ["empty user ID", ""],
      ["invalid user UUID", "invalid-user"],
      ["numeric user ID", 123],
      ["null user ID", null],
      ["undefined user ID", undefined],
      ["whitespace user ID", ` ${USER_ID}`],
    ])("should reject %s", (_label, userId) => {
      expect(() =>
        validateLogoutAllInput({
          userId,
        })
      ).toThrow(
        expect.objectContaining(
          AUTHENTICATION_ERROR
        )
      );
    });

    it.each([
      ["null input", null],
      ["undefined input", undefined],
      ["empty object", {}],
      ["array input", []],
      ["string input", USER_ID],
      [
        "unexpected session ID",
        {
          userId: USER_ID,
          sessionId: SESSION_ID,
        },
      ],
      [
        "unexpected admin flag",
        {
          userId: USER_ID,
          isPlatformAdmin: true,
        },
      ],
    ])("should reject %s", (_label, input) => {
      expect(() =>
        validateLogoutAllInput(input)
      ).toThrow(
        expect.objectContaining(
          AUTHENTICATION_ERROR
        )
      );
    });
  });
});