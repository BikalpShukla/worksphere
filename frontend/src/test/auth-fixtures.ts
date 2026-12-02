import type {
  AuthUser,
  AuthSession,
  UserMembership,
} from "@/types/auth.types";

export function createAuthUser(
  overrides: Partial<AuthUser> = {}
): AuthUser {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Test User",
    email: "user@worksphere.example",
    isPlatformAdmin: false,
    isActive: true,
    emailVerifiedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

export function createAuthSession(
  overrides: Partial<AuthSession> = {}
): AuthSession {
  return {
    user: createAuthUser(),
    sessionId: "22222222-2222-4222-8222-222222222222",
    accessToken: "test-access-token",
    tokenType: "Bearer",
    expiresIn: 900,
    ...overrides,
  };
}

export function createMembership(
  overrides: Partial<UserMembership> = {}
): UserMembership {
  return {
    membershipId:
      "33333333-3333-4333-8333-333333333333",
    organizationId:
      "44444444-4444-4444-8444-444444444444",
    organizationName: "Test Organization",
    organizationSlug: "test-organization",
    role: "TEAM_MEMBER",
    ...overrides,
  };
}

export const TEST_EXPIRES_AT = 1796120100000;