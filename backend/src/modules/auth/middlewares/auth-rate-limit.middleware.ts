import { rateLimit } from "express-rate-limit";
import { env } from "../../../config/env";
import { AppError } from "../../../errors/AppError";

export const authRateLimiter = rateLimit({
  windowMs: env.AUTH_RATE_LIMIT_WINDOW_MS,
  limit: env.AUTH_RATE_LIMIT_MAX,

  standardHeaders: "draft-8",
  legacyHeaders: false,

  handler: (_req, _res, next) => {
    next(
      new AppError(
        "Too many authentication requests. Please try again later.",
        429,
        "AUTH_RATE_LIMIT_EXCEEDED"
      )
    );
  },
});