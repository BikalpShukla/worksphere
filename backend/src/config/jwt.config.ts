import { env } from "./env";

// ==========================================
// WorkSphere JWT Access Token Configuration
// ==========================================

export const JWT_ACCESS_CONFIG = Object.freeze({
  algorithm: "HS256" as const,

  headerType: "JWT" as const,

  tokenType: "access" as const,

  issuer: env.JWT_ISSUER,

  audience: env.JWT_AUDIENCE,

  expiresInSeconds: env.JWT_ACCESS_TTL_SECONDS,

  clockToleranceSeconds: 0,

  maxTokenBytes: 4096,
});

// ==========================================
// JWT signing and verification key
// ==========================================

export function getJwtAccessSecret(): Buffer {
  return Buffer.from(
    env.JWT_ACCESS_SECRET,
    "hex"
  );
}