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

import type {
  AccessTokenInput,
  AccessTokenPayload,
} from "../src/modules/auth/types/jwt.types";

// ==========================================
// WorkSphere JWT Security Tests
// ==========================================

describe("WorkSphere JWT Security Tests", () => {
  const userId = randomUUID();
  const sessionId = randomUUID();

  const currentTime = 1800000000;

  const validInput: AccessTokenInput = {
    userId,
    sessionId,
  };

  const invalidTokenError = {
    statusCode: 401,
    code: "INVALID_ACCESS_TOKEN",
  };

  const expiredTokenError = {
    statusCode: 401,
    code: "ACCESS_TOKEN_EXPIRED",
  };

  beforeEach(() => {
    vi.useFakeTimers();

    vi.setSystemTime(
      new Date(currentTime * 1000)
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // ==========================================
  // Test helpers
  // ==========================================

  function createPayload(): AccessTokenPayload {
    return {
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      tokenType: "access",
      iss: JWT_ACCESS_CONFIG.issuer,
      aud: JWT_ACCESS_CONFIG.audience,
      iat: currentTime,
      exp:
        currentTime +
        JWT_ACCESS_CONFIG.expiresInSeconds,
    };
  }

  function signPayload(
    payload: Record<string, unknown>,
    options: jwt.SignOptions = {},
    secret: Buffer = getJwtAccessSecret()
  ): string {
    return jwt.sign(payload, secret, {
      algorithm: "HS256",
      ...options,
    });
  }

  // ==========================================
  // 1. JWT configuration
  // ==========================================

  describe("JWT configuration", () => {
    it("should use HS256", () => {
      expect(
        JWT_ACCESS_CONFIG.algorithm
      ).toBe("HS256");
    });

    it("should use JWT header type", () => {
      expect(
        JWT_ACCESS_CONFIG.headerType
      ).toBe("JWT");
    });

    it("should use access token type", () => {
      expect(
        JWT_ACCESS_CONFIG.tokenType
      ).toBe("access");
    });

    it("should use a 900-second lifetime", () => {
      expect(
        JWT_ACCESS_CONFIG.expiresInSeconds
      ).toBe(900);
    });

    it("should use zero clock tolerance", () => {
      expect(
        JWT_ACCESS_CONFIG.clockToleranceSeconds
      ).toBe(0);
    });

    it("should limit tokens to 4096 bytes", () => {
      expect(
        JWT_ACCESS_CONFIG.maxTokenBytes
      ).toBe(4096);
    });

    it("should freeze JWT configuration", () => {
      expect(
        Object.isFrozen(JWT_ACCESS_CONFIG)
      ).toBe(true);
    });

    it("should return a 32-byte secret", () => {
      expect(
        getJwtAccessSecret().length
      ).toBe(32);
    });

    it("should return independent secret buffers", () => {
      const first = getJwtAccessSecret();
      const second = getJwtAccessSecret();

      expect(first).not.toBe(second);
      expect(first.equals(second)).toBe(true);

      first[0] = first[0]! ^ 255;

      expect(
        first.equals(getJwtAccessSecret())
      ).toBe(false);

      expect(
        second.equals(getJwtAccessSecret())
      ).toBe(true);
    });

    it("should not include secret in exported configuration", () => {
      expect(
        JSON.stringify(JWT_ACCESS_CONFIG)
      ).not.toContain(
        getJwtAccessSecret().toString("hex")
      );
    });
  });

  // ==========================================
  // 2. Access token generation
  // ==========================================

  describe("generateAccessToken", () => {
    it("should generate a compact JWT", () => {
      const result =
        generateAccessToken(validInput);

      expect(
        result.accessToken.split(".")
      ).toHaveLength(3);
    });

    it("should return Bearer token type", () => {
      expect(
        generateAccessToken(validInput).tokenType
      ).toBe("Bearer");
    });

    it("should return the configured lifetime", () => {
      expect(
        generateAccessToken(validInput).expiresIn
      ).toBe(900);
    });

    it("should generate the expected JWT header", () => {
      const result =
        generateAccessToken(validInput);

      const decoded = jwt.decode(
        result.accessToken,
        { complete: true }
      );

      expect(decoded?.header).toEqual({
        alg: "HS256",
        typ: "JWT",
      });
    });

    it("should generate all required claims", () => {
      const result =
        generateAccessToken(validInput);

      const decoded = jwt.decode(
        result.accessToken
      );

      expect(decoded).toEqual({
        sub: userId,
        sid: sessionId,
        jti: expect.any(String),
        tokenType: "access",
        iss: JWT_ACCESS_CONFIG.issuer,
        aud: JWT_ACCESS_CONFIG.audience,
        iat: currentTime,
        exp: currentTime + 900,
      });
    });

    it("should generate unique access tokens", () => {
      const first =
        generateAccessToken(validInput);

      const second =
        generateAccessToken(validInput);

      expect(first.accessToken).not.toBe(
        second.accessToken
      );
    });

    it("should generate unique token identifiers", () => {
      const first = verifyAccessToken(
        generateAccessToken(validInput).accessToken
      );

      const second = verifyAccessToken(
        generateAccessToken(validInput).accessToken
      );

      expect(first.tokenId).not.toBe(
        second.tokenId
      );
    });

    it("should generate tokens within the size limit", () => {
      const result =
        generateAccessToken(validInput);

      expect(
        Buffer.byteLength(
          result.accessToken,
          "utf8"
        )
      ).toBeLessThanOrEqual(4096);
    });

    it.each([
      {},
      { userId },
      { sessionId },
      { userId: "", sessionId },
      { userId, sessionId: "" },
      { userId: "invalid-uuid", sessionId },
      { userId, sessionId: "invalid-uuid" },
      { userId: 123, sessionId },
      { userId, sessionId: null },
      { userId, sessionId, role: "ADMIN" },
      null,
      undefined,
    ])(
      "should reject invalid generation input case %#",
      (input) => {
        expect(() =>
          generateAccessToken(
            input as unknown as AccessTokenInput
          )
        ).toThrow(
          expect.objectContaining({
            statusCode: 500,
            code: "INVALID_ACCESS_TOKEN_INPUT",
          })
        );
      }
    );
  });

  // ==========================================
  // 3. Valid token verification
  // ==========================================

  describe("Valid access token verification", () => {
    it("should verify a generated access token", () => {
      const result =
        generateAccessToken(validInput);

      expect(
        verifyAccessToken(result.accessToken)
      ).toEqual({
        userId,
        sessionId,
        tokenId: expect.any(String),
        issuedAt: currentTime,
        expiresAt: currentTime + 900,
      });
    });

    it("should verify an independently signed token", () => {
      const payload = createPayload();

      const token = signPayload({
        ...payload,
      });

      expect(
        verifyAccessToken(token)
      ).toEqual({
        userId: payload.sub,
        sessionId: payload.sid,
        tokenId: payload.jti,
        issuedAt: payload.iat,
        expiresAt: payload.exp,
      });
    });

    it("should accept a token before expiration", () => {
      const token =
        generateAccessToken(validInput).accessToken;

      vi.setSystemTime(
        new Date((currentTime + 899) * 1000)
      );

      expect(
        verifyAccessToken(token).userId
      ).toBe(userId);
    });

    it("should accept a shorter valid lifetime", () => {
      const token = signPayload({
        ...createPayload(),
        exp: currentTime + 60,
      });

      expect(
        verifyAccessToken(token).expiresAt
      ).toBe(currentTime + 60);
    });
  });

  // ==========================================
  // 4. Invalid token formats
  // ==========================================

  describe("Invalid token formats", () => {
    it.each([
      "",
      " ",
      "invalid-token",
      "a.b",
      "a.b.c.d",
      "a..c",
      ".b.c",
      "a.b.",
      "a.b.c=",
      "a.b.c!",
      "a.b.c\n",
      "Bearer a.b.c",
      "a.b.c d",
    ])(
      "should reject invalid token format case %#",
      (token) => {
        expect(() =>
          verifyAccessToken(token)
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );

    it.each([
      undefined,
      null,
      123,
      {},
      [],
    ])(
      "should reject non-string tokens case %#",
      (token) => {
        expect(() =>
          verifyAccessToken(
            token as unknown as string
          )
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );

    it("should reject oversized tokens", () => {
      const token =
        "a".repeat(4097) + ".b.c";

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });
  });

  // ==========================================
  // 5. Signature and algorithm security
  // ==========================================

  describe("Signature and algorithm security", () => {
    it("should reject a token signed with another secret", () => {
      const wrongSecret = getJwtAccessSecret();

      wrongSecret[0] = wrongSecret[0]! ^ 255;

      const token = signPayload(
        { ...createPayload() },
        {},
        wrongSecret
      );

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it("should reject a tampered signature", () => {
      const token =
        generateAccessToken(validInput).accessToken;

      const parts = token.split(".");

      const signature = parts[2]!;

      parts[2] =
        (signature[0] === "A" ? "B" : "A") +
        signature.slice(1);

      expect(() =>
        verifyAccessToken(parts.join("."))
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it("should reject a tampered payload", () => {
      const token =
        generateAccessToken(validInput).accessToken;

      const parts = token.split(".");

      const payload = {
        ...createPayload(),
        sub: randomUUID(),
      };

      parts[1] = Buffer.from(
        JSON.stringify(payload)
      ).toString("base64url");

      expect(() =>
        verifyAccessToken(parts.join("."))
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it.each(["HS384", "HS512"] as const)(
      "should reject algorithm %s",
      (algorithm) => {
        const token = signPayload(
          { ...createPayload() },
          { algorithm }
        );

        expect(() =>
          verifyAccessToken(token)
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );

    it("should reject unsigned tokens", () => {
      const token = jwt.sign(
        createPayload(),
        null,
        { algorithm: "none" }
      );

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });
  });

  // ==========================================
  // 6. Header validation
  // ==========================================

  describe("JWT header validation", () => {
    it("should reject an incorrect header type", () => {
      const token = signPayload(
        { ...createPayload() },
        {
          header: {
            alg: "HS256",
            typ: "OTHER",
          },
        }
      );

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it("should reject unexpected header properties", () => {
      const token = signPayload(
        { ...createPayload() },
        {
          header: {
            alg: "HS256",
            typ: "JWT",
            kid: "unexpected-key-id",
          },
        }
      );

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });
  });

  // ==========================================
  // 7. Runtime payload validation
  // ==========================================

  describe("JWT payload validation", () => {
    it.each([
      ["sub", "invalid-user"],
      ["sid", "invalid-session"],
      ["jti", "invalid-token-id"],
      ["tokenType", "refresh"],
      ["iss", "wrong-issuer"],
      ["aud", "wrong-audience"],
      ["iat", -1],
      ["iat", currentTime + 0.5],
      ["exp", currentTime + 60.5],
      ["sub", 123],
      ["sid", null],
      ["aud", [JWT_ACCESS_CONFIG.audience]],
    ])(
      "should reject invalid claim %s case %#",
      (claim, value) => {
        const token = signPayload({
          ...createPayload(),
          [String(claim)]: value,
        });

        expect(() =>
          verifyAccessToken(token)
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );

    it.each([
      "sub",
      "sid",
      "jti",
      "tokenType",
      "iss",
      "aud",
      "iat",
      "exp",
    ])(
      "should reject missing claim %s",
      (claim) => {
        const payload: Record<string, unknown> = {
          ...createPayload(),
        };

        delete payload[claim];

        const token = signPayload(
          payload,
          claim === "iat"
            ? { noTimestamp: true }
            : {}
        );

        expect(() =>
          verifyAccessToken(token)
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );

    it.each([
      { role: "ADMIN" },
      { isPlatformAdmin: true },
      { organizationId: randomUUID() },
      { passwordHash: "unexpected-value" },
    ])(
      "should reject unexpected payload claim case %#",
      (extraClaims) => {
        const token = signPayload({
          ...createPayload(),
          ...extraClaims,
        });

        expect(() =>
          verifyAccessToken(token)
        ).toThrow(
          expect.objectContaining(
            invalidTokenError
          )
        );
      }
    );
  });

  // ==========================================
  // 8. Temporal security validation
  // ==========================================

  describe("Temporal claims validation", () => {
    it("should reject an expired access token", () => {
      const token = signPayload({
        ...createPayload(),
        iat: currentTime - 901,
        exp: currentTime - 1,
      });

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          expiredTokenError
        )
      );
    });

    it("should reject a token at its exact expiration time", () => {
      const token =
        generateAccessToken(validInput).accessToken;

      vi.setSystemTime(
        new Date((currentTime + 900) * 1000)
      );

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          expiredTokenError
        )
      );
    });

    it("should reject a future issued-at timestamp", () => {
      const token = signPayload({
        ...createPayload(),
        iat: currentTime + 1,
        exp: currentTime + 900,
      });

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it("should reject a token exceeding the maximum lifetime", () => {
      const token = signPayload({
        ...createPayload(),
        exp: currentTime + 901,
      });

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });

    it("should reject a token that is not yet active", () => {
      const token = signPayload({
        ...createPayload(),
        nbf: currentTime + 60,
      });

      expect(() =>
        verifyAccessToken(token)
      ).toThrow(
        expect.objectContaining(
          invalidTokenError
        )
      );
    });
  });
});