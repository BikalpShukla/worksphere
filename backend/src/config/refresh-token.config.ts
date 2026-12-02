import { env } from "./env";

// ==========================================
// Refresh Token Security Configuration
// ==========================================

export const REFRESH_TOKEN_CONFIG = Object.freeze({
  randomBytes: 32,

  encoding: "hex" as const,

  tokenLength: 64,

  hashAlgorithm: "sha256" as const,

  hashEncoding: "hex" as const,

  hashLength: 64,

  expiresInSeconds: env.REFRESH_TOKEN_TTL_SECONDS,
});