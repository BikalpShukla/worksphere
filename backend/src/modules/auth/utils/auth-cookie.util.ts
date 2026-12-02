import type {
  CookieOptions,
  Request,
  Response,
} from "express";

import { env } from "../../../config/env";

const AUTH_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/api/v1/auth",
};

export function setRefreshTokenCookie(
  res: Response,
  refreshToken: string,
  expiresAt: Date
): void {
  res.cookie(env.AUTH_COOKIE_NAME, refreshToken, {
    ...AUTH_COOKIE_OPTIONS,
    expires: expiresAt,
  });
}

export function getRefreshTokenCookie(
  req: Request
): string | undefined {
  const token: unknown =
    req.cookies?.[env.AUTH_COOKIE_NAME];

  return typeof token === "string"
    ? token
    : undefined;
}

export function clearRefreshTokenCookie(
  res: Response
): void {
  res.clearCookie(
    env.AUTH_COOKIE_NAME,
    AUTH_COOKIE_OPTIONS
  );
}