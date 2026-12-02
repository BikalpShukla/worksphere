import type {
  AuthUser,
  AuthUserCredentials,
} from "./auth-repository.types";

/**
 * Credentials required for authentication.
 */
export interface LoginInput {
  readonly email: string;
  readonly password: string;
}

/**
 * Input required for refresh token rotation.
 */
export interface RefreshSessionInput {
  readonly refreshToken: string;
}

/**
 * Identifies an authenticated user session.
 */
export interface AuthenticatedSessionIdentity {
  readonly userId: string;
  readonly sessionId: string;
}

/**
 * Input required to revoke the current session.
 */
export interface LogoutInput
  extends AuthenticatedSessionIdentity {}

/**
 * Input required to revoke all sessions of a user.
 */
export interface LogoutAllInput {
  readonly userId: string;
}

/**
 * Public authentication user information.
 *
 * Password hashes and refresh token hashes must
 * never be included in this object.
 */
export type AuthenticatedUser = AuthUser;

/**
 * Internal credential verification result.
 *
 * This type must never be returned directly
 * through an HTTP response.
 */
export interface VerifiedCredentials {
  readonly user: AuthUserCredentials;
}

/**
 * Public access token information.
 */
export interface AuthAccessToken {
  readonly accessToken: string;
  readonly tokenType: "Bearer";
  readonly expiresIn: number;
}

/**
 * Internal session token information.
 *
 * The raw refresh token is intended for secure
 * HTTP-only cookie handling by the controller.
 */
export interface AuthSessionTokens
  extends AuthAccessToken {
  readonly refreshToken: string;
  readonly refreshTokenExpiresAt: Date;
}

/**
 * Successful authentication service result.
 *
 * Controllers must explicitly construct the
 * public response and must not serialize
 * this entire object.
 */
export interface AuthSessionResult {
  readonly user: AuthenticatedUser;
  readonly sessionId: string;
  readonly tokens: AuthSessionTokens;
}

/**
 * Safe public authentication response.
 *
 * Raw refresh tokens and password hashes
 * are deliberately excluded.
 */
export interface AuthPublicResponse
  extends AuthAccessToken {
  readonly user: AuthenticatedUser;
  readonly sessionId: string;
}

/**
 * Supported refresh token rejection reasons.
 */
export const AUTH_REFRESH_FAILURE_REASON = Object.freeze({
  INVALID_TOKEN: "INVALID_TOKEN",
  EXPIRED_TOKEN: "EXPIRED_TOKEN",
  REVOKED_TOKEN: "REVOKED_TOKEN",
  TOKEN_REUSE: "TOKEN_REUSE",
  INACTIVE_USER: "INACTIVE_USER",
} as const);

export type AuthRefreshFailureReason =
  (typeof AUTH_REFRESH_FAILURE_REASON)[keyof typeof AUTH_REFRESH_FAILURE_REASON];

/**
 * Successful refresh transaction result.
 */
export interface RefreshTransactionSuccess {
  readonly success: true;
  readonly session: AuthSessionResult;
}

/**
 * Rejected refresh transaction result.
 *
 * Returning a failure instead of throwing inside
 * a transaction allows security-related revocation
 * changes to commit before an authentication
 * error is returned.
 */
export interface RefreshTransactionFailure {
  readonly success: false;
  readonly reason: AuthRefreshFailureReason;
}

/**
 * Discriminated union for refresh transactions.
 */
export type RefreshTransactionResult =
  | RefreshTransactionSuccess
  | RefreshTransactionFailure;

/**
 * Result of a session revocation operation.
 */
export interface LogoutResult {
  readonly revokedSessions: number;
}

/**
 * Authentication service contract.
 */
export interface AuthenticationService {
  login(input: LoginInput): Promise<AuthSessionResult>;

  refresh(
    input: RefreshSessionInput
  ): Promise<AuthSessionResult>;

  logout(input: LogoutInput): Promise<LogoutResult>;

  logoutAll(input: LogoutAllInput): Promise<LogoutResult>;
}