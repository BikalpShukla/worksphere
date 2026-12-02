import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";

import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";

import {
  JWT_ACCESS_CONFIG,
  getJwtAccessSecret,
} from "../src/config/jwt.config";

import {
  generateAccessToken,
  verifyAccessToken,
} from "../src/modules/auth/utils/jwt.util";

// ==========================================
// Mock JWT signing and verification
// ==========================================

vi.mock("jsonwebtoken", async () => {
  const { createRequire } =
    await import("node:module");

  const require = createRequire(
    import.meta.url
  );

  const actual = require(
    "jsonwebtoken"
  ) as typeof import("jsonwebtoken");

  const mockedJwt = {
    ...actual,

    sign: vi.fn(),

    verify: vi.fn(),

    TokenExpiredError:
      actual.TokenExpiredError,

    JsonWebTokenError:
      actual.JsonWebTokenError,

    NotBeforeError:
      actual.NotBeforeError,
  };

  return {
    ...mockedJwt,

    default: mockedJwt,
  };
});

describe("WorkSphere JWT Error Handling Tests", () => {
  const userId = randomUUID();
  const sessionId = randomUUID();

  const currentTime = 1800000000;

  const input = {
    userId,
    sessionId,
  };

  const token = "header.payload.signature";

  function createVerifiedToken(): jwt.Jwt {
    return {
      header: {
        alg: "HS256",
        typ: "JWT",
      },

      payload: {
        sub: userId,
        sid: sessionId,
        jti: randomUUID(),
        tokenType: "access",
        iss: JWT_ACCESS_CONFIG.issuer,
        aud: JWT_ACCESS_CONFIG.audience,
        iat: currentTime,
        exp: currentTime + 900,
      },

      signature: "signature",
    };
  }

  beforeEach(() => {
    vi.resetAllMocks();

    vi.useFakeTimers();

    vi.setSystemTime(
      new Date(currentTime * 1000)
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ==========================================
  // 1. Token generation failures
  // ==========================================

  it("should pass secure signing options to JWT", () => {
    vi.mocked(jwt.sign).mockReturnValue(
      token as never
    );

    expect(
      generateAccessToken(input)
    ).toEqual({
      accessToken: token,
      tokenType: "Bearer",
      expiresIn: 900,
    });

    expect(jwt.sign).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        sub: userId,
        sid: sessionId,
        tokenType: "access",
        iat: currentTime,
        exp: currentTime + 900,
      }),

      getJwtAccessSecret(),

      {
        algorithm: "HS256",
        header: {
          alg: "HS256",
          typ: "JWT",
        },
      }
    );
  });

  it("should not sign invalid generation input", () => {
    expect(() =>
      generateAccessToken({
        userId: "invalid",
        sessionId,
      })
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_ACCESS_TOKEN_INPUT",
      })
    );

    expect(jwt.sign).not.toHaveBeenCalled();
  });

  it("should convert signing failures into safe errors", () => {
    vi.mocked(jwt.sign).mockImplementation(
      () => {
        throw new Error("Internal signing failure");
      }
    );

    expect(() =>
      generateAccessToken(input)
    ).toThrow(
      expect.objectContaining({
        statusCode: 500,
        code: "ACCESS_TOKEN_GENERATION_FAILED",
        message: "Access token generation failed",
      })
    );
  });

  it("should not expose the signing secret in errors", () => {
    vi.mocked(jwt.sign).mockImplementation(
      () => {
        throw new Error(
          getJwtAccessSecret().toString("hex")
        );
      }
    );

    expect(() =>
      generateAccessToken(input)
    ).toThrow(
      /^Access token generation failed$/
    );
  });

  it.each([
    "",
    "invalid-token",
    "a".repeat(4097) + ".b.c",
  ])(
    "should reject invalid generated tokens case %#",
    (invalidToken) => {
      vi.mocked(jwt.sign).mockReturnValue(
        invalidToken as never
      );

      expect(() =>
        generateAccessToken(input)
      ).toThrow(
        expect.objectContaining({
          statusCode: 500,
          code: "ACCESS_TOKEN_GENERATION_FAILED",
        })
      );
    }
  );

  // ==========================================
  // 2. Token verification failures
  // ==========================================

  it("should pass secure verification options to JWT", () => {
    const verified = createVerifiedToken();

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(
      verifyAccessToken(token).userId
    ).toBe(userId);

    expect(
      jwt.verify
    ).toHaveBeenCalledExactlyOnceWith(
      token,
      getJwtAccessSecret(),
      {
        algorithms: ["HS256"],
        issuer: JWT_ACCESS_CONFIG.issuer,
        audience: JWT_ACCESS_CONFIG.audience,
        clockTolerance: 0,
        clockTimestamp: currentTime,
        ignoreExpiration: false,
        ignoreNotBefore: false,
        complete: true,
      }
    );
  });

  it("should not verify malformed tokens", () => {
    expect(() =>
      verifyAccessToken("invalid-token")
    ).toThrow(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_ACCESS_TOKEN",
      })
    );

    expect(jwt.verify).not.toHaveBeenCalled();
  });

  it("should map JWT expiration errors", () => {
    vi.mocked(jwt.verify).mockImplementation(
      () => {
        throw new jwt.TokenExpiredError(
          "Internal expiration message",
          new Date()
        );
      }
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        statusCode: 401,
        code: "ACCESS_TOKEN_EXPIRED",
        message: "Access token has expired",
      })
    );
  });

  it("should map invalid JWT errors", () => {
    vi.mocked(jwt.verify).mockImplementation(
      () => {
        throw new jwt.JsonWebTokenError(
          "Internal invalid token message"
        );
      }
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_ACCESS_TOKEN",
        message: "Invalid access token",
      })
    );
  });

  it("should map unexpected verification failures", () => {
    vi.mocked(jwt.verify).mockImplementation(
      () => {
        throw new Error(
          "Internal verification failure"
        );
      }
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        statusCode: 500,
        code: "ACCESS_TOKEN_VERIFICATION_FAILED",
        message: "Access token verification failed",
      })
    );
  });

  it("should not expose token contents in errors", () => {
    vi.mocked(jwt.verify).mockImplementation(
      () => {
        throw new Error(
          `Verification failed for ${token}`
        );
      }
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      /^Access token verification failed$/
    );
  });

  it("should reject a verified token with an invalid header", () => {
    const verified = createVerifiedToken();

    verified.header.typ = "INVALID";

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_ACCESS_TOKEN",
      })
    );
  });

  it("should reject a string payload", () => {
    const verified = createVerifiedToken();

    verified.payload = "invalid-payload";

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_ACCESS_TOKEN",
      })
    );
  });

  // ==========================================
  // 3. Defensive temporal validation
  // ==========================================

  it("should reject expiration before issued-at time", () => {
    const verified = createVerifiedToken();

    verified.payload = {
      ...(verified.payload as jwt.JwtPayload),
      iat: currentTime,
      exp: currentTime - 1,
    };

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_ACCESS_TOKEN",
      })
    );
  });

  it("should reject expiration equal to issued-at time", () => {
    const verified = createVerifiedToken();

    verified.payload = {
      ...(verified.payload as jwt.JwtPayload),
      iat: currentTime,
      exp: currentTime,
    };

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        code: "INVALID_ACCESS_TOKEN",
      })
    );
  });

  it("should independently reject expired verified claims", () => {
    const verified = createVerifiedToken();

    verified.payload = {
      ...(verified.payload as jwt.JwtPayload),
      iat: currentTime - 900,
      exp: currentTime - 1,
    };

    vi.mocked(jwt.verify).mockReturnValue(
      verified as never
    );

    expect(() =>
      verifyAccessToken(token)
    ).toThrow(
      expect.objectContaining({
        code: "ACCESS_TOKEN_EXPIRED",
      })
    );
  });
});