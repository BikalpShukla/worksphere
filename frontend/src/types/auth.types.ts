export interface AuthUser {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly isPlatformAdmin: boolean;
  readonly isActive: boolean;
  readonly emailVerifiedAt: string | null;
}

export interface LoginCredentials {
  readonly email: string;
  readonly password: string;
}

export interface AuthSession {
  readonly user: AuthUser;
  readonly sessionId: string;
  readonly accessToken: string;
  readonly tokenType: "Bearer";
  readonly expiresIn: number;
}

export interface LogoutResult {
  readonly revokedSessions: number;
}

export interface ApiSuccessResponse<T> {
  readonly success: true;
  readonly message: string;
  readonly data: T;
}

export interface ApiErrorResponse {
  readonly success: false;

  readonly error: {
    readonly code: string;
    readonly message: string;
  };
}

export type ApiResponse<T> =
  | ApiSuccessResponse<T>
  | ApiErrorResponse;

export type LoginResponse =
  ApiSuccessResponse<AuthSession>;

export type RefreshResponse =
  ApiSuccessResponse<AuthSession>;

export type LogoutResponse =
  ApiSuccessResponse<LogoutResult>;

export type AuthStatus =
  | "initializing"
  | "authenticated"
  | "unauthenticated"
  | "unavailable";

export interface AuthState {
  user: AuthUser | null;
  sessionId: string | null;
  accessToken: string | null;
  expiresAt: number | null;
  status: AuthStatus;
  error: string | null;
}

export const ORGANIZATION_ROLES = Object.freeze({
  ORGANIZATION_OWNER: "ORGANIZATION_OWNER",
  PROJECT_MANAGER: "PROJECT_MANAGER",
  TEAM_MEMBER: "TEAM_MEMBER",
  AUDITOR: "AUDITOR",
} as const);

export type OrganizationRole =
  (typeof ORGANIZATION_ROLES)[keyof typeof ORGANIZATION_ROLES];

  export interface UserMembership {
  readonly membershipId: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly organizationSlug: string;
  readonly role: OrganizationRole;
}

export interface MembershipListResult {
  readonly memberships: readonly UserMembership[];
}