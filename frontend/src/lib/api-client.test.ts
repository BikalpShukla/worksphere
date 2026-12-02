import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { z } from "zod";

import {
  apiRequest,
  ApiError,
} from "./api-client";

vi.mock("@/lib/env", () => ({
  env: {
    API_BASE_URL:
      "http://localhost:5000/api/v1",
  },
}));

const responseSchema = z.object({
  success: z.literal(true),
  data: z.string(),
});

const validPayload = {
  success: true,
  data: "test-result",
};

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(
  payload: unknown = validPayload,
  status = 200
): Response {
  return new Response(
    JSON.stringify(payload),
    {
      status,
      headers: {
        "Content-Type": "application/json",
      },
    }
  );
}

describe("API Client", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("should create a structured API error", () => {
    const error = new ApiError(
      "Request failed",
      403,
      "ACCESS_DENIED"
    );

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ApiError");
    expect(error.message).toBe("Request failed");
    expect(error.statusCode).toBe(403);
    expect(error.code).toBe("ACCESS_DENIED");
  });

  it("should execute a GET request by default", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    const result = await apiRequest(
      "/projects",
      responseSchema
    );

    expect(result).toEqual(validPayload);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/projects",
      expect.objectContaining({
        method: "GET",
      })
    );
  });

  it.each([
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
  ] as const)(
    "should support %s requests",
    async (method) => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse()
      );

      await apiRequest(
        "/projects",
        responseSchema,
        { method }
      );

      expect(fetchMock).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ method })
      );
    }
  );

  it("should include secure request options", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    await apiRequest(
      "/projects",
      responseSchema
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(options).toMatchObject({
      credentials: "include",
      cache: "no-store",
      redirect: "error",
    });

    const headers = new Headers(options?.headers);

    expect(headers.get("Accept")).toBe(
      "application/json"
    );
  });

  it("should serialize JSON request bodies", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    const body = {
      name: "Test Project",
    };

    await apiRequest(
      "/projects",
      responseSchema,
      {
        method: "POST",
        body,
      }
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(options?.body).toBe(
      JSON.stringify(body)
    );

    expect(
      new Headers(options?.headers)
        .get("Content-Type")
    ).toBe("application/json");
  });

  it("should omit body and content type when absent", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    await apiRequest(
      "/projects",
      responseSchema
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(options).not.toHaveProperty("body");

    expect(
      new Headers(options?.headers)
        .has("Content-Type")
    ).toBe(false);
  });

  it("should include the bearer access token", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    await apiRequest(
      "/projects",
      responseSchema,
      {
        accessToken: "test-access-token",
      }
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(
      new Headers(options?.headers)
        .get("Authorization")
    ).toBe("Bearer test-access-token");
  });

  it("should omit authorization when no token is provided", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    await apiRequest(
      "/projects",
      responseSchema
    );

    const options = fetchMock.mock.calls[0]?.[1];

    expect(
      new Headers(options?.headers)
        .has("Authorization")
    ).toBe(false);
  });

  it("should forward the abort signal", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    const controller = new AbortController();

    await apiRequest(
      "/projects",
      responseSchema,
      {
        signal: controller.signal,
      }
    );

    expect(
      fetchMock.mock.calls[0]?.[1]?.signal
    ).toBe(controller.signal);
  });

  it("should preserve query parameters", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse()
    );

    await apiRequest(
      "/projects?page=2&limit=10",
      responseSchema
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:5000/api/v1/projects?page=2&limit=10",
      expect.any(Object)
    );
  });

  it.each([
    "projects",
    "//evil.example/projects",
    "/projects\\invalid",
    "/projects#fragment",
    "/../admin",
    "/%2e%2e/admin",
  ])(
    "should reject unsafe API path %s",
    async (path) => {
      await expect(
        apiRequest(path, responseSchema)
      ).rejects.toMatchObject({
        statusCode: 0,
        code: "INVALID_API_PATH",
      });

      expect(fetchMock).not.toHaveBeenCalled();
    }
  );

  it("should map network failures", async () => {
    fetchMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch")
    );

    await expect(
      apiRequest("/projects", responseSchema)
    ).rejects.toMatchObject({
      statusCode: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("should preserve aborted request errors", async () => {
    const controller = new AbortController();

    controller.abort();

    const error = new DOMException(
      "Request aborted",
      "AbortError"
    );

    fetchMock.mockRejectedValueOnce(error);

    await expect(
      apiRequest(
        "/projects",
        responseSchema,
        {
          signal: controller.signal,
        }
      )
    ).rejects.toBe(error);
  });

  it("should reject invalid JSON responses", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("invalid-json", {
        status: 200,
      })
    );

    await expect(
      apiRequest("/projects", responseSchema)
    ).rejects.toMatchObject({
      statusCode: 200,
      code: "INVALID_API_RESPONSE",
    });
  });

  it("should preserve structured backend errors", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          success: false,
          error: {
            code: "ACCESS_DENIED",
            message: "Permission denied",
          },
        },
        403
      )
    );

    await expect(
      apiRequest("/projects", responseSchema)
    ).rejects.toMatchObject({
      statusCode: 403,
      code: "ACCESS_DENIED",
      message: "Permission denied",
    });
  });

  it("should handle unstructured HTTP errors", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        { message: "Unexpected error" },
        500
      )
    );

    await expect(
      apiRequest("/projects", responseSchema)
    ).rejects.toMatchObject({
      statusCode: 500,
      code: "API_REQUEST_FAILED",
    });
  });

  it("should reject invalid success payloads", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        success: true,
        data: 123,
      })
    );

    await expect(
      apiRequest("/projects", responseSchema)
    ).rejects.toMatchObject({
      statusCode: 200,
      code: "INVALID_API_RESPONSE",
    });
  });
});