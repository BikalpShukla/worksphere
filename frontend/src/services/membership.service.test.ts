import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { makeStore } from "@/store";

import {
  setSession,
} from "@/features/auth/auth.slice";

import {
  createAuthSession,
  createMembership,
} from "@/test/auth-fixtures";

import {
  getMemberships,
} from "./membership.service";

vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL:
      "http://localhost:5000/api/v1",
  },
}));

const fetchMock = vi.fn<typeof fetch>();

function authenticatedStore() {
  const store = makeStore();

  store.dispatch(
    setSession({
      session: createAuthSession(),
      expiresAt: Date.now() + 900000,
    })
  );

  return store;
}

function respond(
  payload: unknown,
  status = 200
): void {
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify(payload), {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    })
  );
}

function membershipResponse(
  memberships: unknown
) {
  return {
    success: true,
    message: "Memberships retrieved",
    data: {
      memberships,
    },
  };
}

describe("Membership Service", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should retrieve authenticated user memberships", async () => {
    const store = authenticatedStore();

    const membership = createMembership();

    respond(
      membershipResponse([membership])
    );

    await expect(
      getMemberships(store)
    ).resolves.toEqual([membership]);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/auth/memberships",
      expect.objectContaining({
        method: "GET",
        credentials: "include",
      })
    );

    expect(
      new Headers(
        fetchMock.mock.calls[0]?.[1]?.headers
      ).get("Authorization")
    ).toBe("Bearer test-access-token");
  });

  it("should return an empty membership list", async () => {
    respond(membershipResponse([]));

    await expect(
      getMemberships(authenticatedStore())
    ).resolves.toEqual([]);
  });

  it("should support multiple organizations", async () => {
    const memberships = [
      createMembership({
        role: "ORGANIZATION_OWNER",
      }),
      createMembership({
        membershipId:
          "55555555-5555-4555-8555-555555555555",
        organizationId:
          "66666666-6666-4666-8666-666666666666",
        organizationName: "Second Organization",
        organizationSlug: "second-organization",
        role: "PROJECT_MANAGER",
      }),
    ];

    respond(membershipResponse(memberships));

    await expect(
      getMemberships(authenticatedStore())
    ).resolves.toEqual(memberships);
  });

  it.each([
    "ORGANIZATION_OWNER",
    "PROJECT_MANAGER",
    "TEAM_MEMBER",
    "AUDITOR",
  ] as const)(
    "should support membership role %s",
    async (role) => {
      const membership = createMembership({
        role,
      });

      respond(
        membershipResponse([membership])
      );

      await expect(
        getMemberships(authenticatedStore())
      ).resolves.toEqual([membership]);
    }
  );

  it.each([
    { membershipId: "invalid-id" },
    { organizationId: "invalid-id" },
    { role: "PLATFORM_ADMIN" },
  ])(
    "should reject invalid membership payload %#",
    async (overrides) => {
      respond(
        membershipResponse([
          {
            ...createMembership(),
            ...overrides,
          },
        ])
      );

      await expect(
        getMemberships(authenticatedStore())
      ).rejects.toMatchObject({
        code: "INVALID_API_RESPONSE",
      });
    }
  );

  it("should reject unauthenticated membership requests", async () => {
    const store = makeStore();

    await expect(
      getMemberships(store)
    ).rejects.toMatchObject({
      statusCode: 401,
      code: "AUTHENTICATION_REQUIRED",
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("should propagate membership access denial", async () => {
    respond(
      {
        success: false,
        error: {
          code: "TENANT_ACCESS_DENIED",
          message: "Access denied",
        },
      },
      403
    );

    await expect(
      getMemberships(authenticatedStore())
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "TENANT_ACCESS_DENIED",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});