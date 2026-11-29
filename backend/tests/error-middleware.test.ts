import { describe, it, expect, vi } from "vitest";

import type {
  Request,
  Response,
} from "express";

import { errorMiddleware } from "../src/middlewares/error.middleware";

describe("WorkSphere Error Middleware Edge Cases", () => {
  it("should delegate errors when response headers are already sent", () => {
    const error = new Error("Response already started");

    const req = {} as Request;

    const status = vi.fn();
    const json = vi.fn();

    const res = {
      headersSent: true,
      status,
      json,
    } as unknown as Response;

    const next = vi.fn();

    errorMiddleware(error, req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(error);

    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });
});