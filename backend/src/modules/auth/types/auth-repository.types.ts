import type {
  Prisma,
} from "../../../generated/prisma/client";

// ==========================================
// Database Client Types
// ==========================================

// Supports both the centralized Prisma client
// and an interactive transaction client.

export type AuthRepositoryClient = Pick<
  Prisma.TransactionClient,
  "user" | "refreshToken"
>;

// ==========================================
// Public Authentication User Selection
// ==========================================

export const AUTH_USER_SELECT = {
  id: true,

  name: true,

  email: true,

  isPlatformAdmin: true,

  isActive: true,

  emailVerifiedAt: true,
} as const satisfies Prisma.UserSelect;

// ==========================================
// User Credentials Selection
// ==========================================

// Password hash is selected only when
// explicitly required for authentication.

export const AUTH_USER_CREDENTIALS_SELECT = {
  ...AUTH_USER_SELECT,

  passwordHash: true,
} as const satisfies Prisma.UserSelect;

// ==========================================
// Refresh Token Selection
// ==========================================

export const AUTH_REFRESH_TOKEN_SELECT = {
  id: true,

  userId: true,

  familyId: true,

  tokenHash: true,

  replacedByTokenId: true,

  expiresAt: true,

  revokedAt: true,

  lastUsedAt: true,

  revocationReason: true,

  createdAt: true,
} as const satisfies Prisma.RefreshTokenSelect;

// ==========================================
// Active Session Selection
// ==========================================

// Excludes the stored token hash because
// session authorization does not require it.

export const AUTH_SESSION_SELECT = {
  id: true,

  userId: true,

  familyId: true,

  expiresAt: true,

  revokedAt: true,

  user: {
    select: AUTH_USER_SELECT,
  },
} as const satisfies Prisma.RefreshTokenSelect;

// ==========================================
// User Result Types
// ==========================================

export type AuthUser =
  Prisma.UserGetPayload<{
    select: typeof AUTH_USER_SELECT;
  }>;

export type AuthUserCredentials =
  Prisma.UserGetPayload<{
    select: typeof AUTH_USER_CREDENTIALS_SELECT;
  }>;

// ==========================================
// Refresh Token Result Types
// ==========================================

export type AuthRefreshToken =
  Prisma.RefreshTokenGetPayload<{
    select: typeof AUTH_REFRESH_TOKEN_SELECT;
  }>;

export type AuthSession =
  Prisma.RefreshTokenGetPayload<{
    select: typeof AUTH_SESSION_SELECT;
  }>;

// ==========================================
// Password Hash Update Input
// ==========================================

export interface UpdatePasswordHashInput {
  readonly userId: string;

  readonly currentPasswordHash: string;

  readonly newPasswordHash: string;
}

// ==========================================
// Refresh Token Creation Input
// ==========================================

export interface CreateRefreshTokenInput {
  readonly userId: string;

  readonly familyId: string;

  readonly tokenHash: string;

  readonly expiresAt: Date;
}

// ==========================================
// Session Identity Input
// ==========================================

export interface AuthSessionIdentity {
  readonly userId: string;

  readonly familyId: string;
}

// ==========================================
// Refresh Token Identity Input
// ==========================================

export interface RefreshTokenIdentity
  extends AuthSessionIdentity {
  readonly tokenId: string;
}

// ==========================================
// Session Lookup Input
// ==========================================

export interface FindActiveSessionInput
  extends AuthSessionIdentity {
  readonly currentTime: Date;
}

// ==========================================
// Token Revocation Reasons
// ==========================================

export const AUTH_REVOCATION_REASON =
  Object.freeze({
    ROTATED: "ROTATED",

    LOGOUT: "LOGOUT",

    TOKEN_REUSE: "TOKEN_REUSE",

    PASSWORD_CHANGED: "PASSWORD_CHANGED",

    ACCOUNT_DISABLED: "ACCOUNT_DISABLED",

    ADMIN_REVOKED: "ADMIN_REVOKED",
  } as const);

export type AuthRevocationReason =
  (typeof AUTH_REVOCATION_REASON)[
    keyof typeof AUTH_REVOCATION_REASON
  ];

// ==========================================
// Individual Token Revocation Input
// ==========================================

export interface RevokeRefreshTokenInput
  extends RefreshTokenIdentity {
  readonly revokedAt: Date;

  readonly reason: AuthRevocationReason;
}

// ==========================================
// Token Rotation Claim Input
// ==========================================

export interface ClaimRefreshTokenInput
  extends RefreshTokenIdentity {
  readonly currentTime: Date;
}

// ==========================================
// Replacement Token Linking Input
// ==========================================

export interface LinkReplacementTokenInput
  extends RefreshTokenIdentity {
  readonly replacementTokenId: string;
}

// ==========================================
// Token Family Revocation Input
// ==========================================

export interface RevokeTokenFamilyInput
  extends AuthSessionIdentity {
  readonly revokedAt: Date;

  readonly reason: AuthRevocationReason;
}

// ==========================================
// All User Sessions Revocation Input
// ==========================================

export interface RevokeUserSessionsInput {
  readonly userId: string;

  readonly revokedAt: Date;

  readonly reason: AuthRevocationReason;
}