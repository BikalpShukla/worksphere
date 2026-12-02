import type { Socket } from "socket.io";

import {
  verifyAccessToken,
} from "../../auth/utils/jwt.util";

import {
  findActiveSession,
} from "../../auth/repositories/refresh-token.repository";

import type {
  VerifiedAccessToken,
} from "../../auth/types/jwt.types";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from "../types/realtime.types";

export type WorkSphereSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export async function assertActiveSocketSession(
  identity: VerifiedAccessToken
): Promise<void> {
  if (
    identity.expiresAt <=
    Math.floor(Date.now() / 1000)
  ) {
    throw new Error("ACCESS_TOKEN_EXPIRED");
  }

  const session = await findActiveSession({
    userId: identity.userId,

    familyId: identity.sessionId,

    currentTime: new Date(),
  });

  if (
    !session ||
    session.userId !== identity.userId ||
    session.familyId !== identity.sessionId ||
    session.user.id !== identity.userId ||
    !session.user.isActive ||
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= Date.now()
  ) {
    throw new Error("INVALID_SESSION");
  }

  if (
    identity.expiresAt <=
    Math.floor(Date.now() / 1000)
  ) {
    throw new Error("ACCESS_TOKEN_EXPIRED");
  }
}

export async function authenticateSocket(
  socket: WorkSphereSocket,
  next: (error?: Error) => void
): Promise<void> {
  try {
    const token: unknown =
      socket.handshake.auth.accessToken;

    if (
      typeof token !== "string" ||
      Buffer.byteLength(token, "utf8") > 4096
    ) {
      next(new Error("AUTHENTICATION_REQUIRED"));
      return;
    }

    const identity = verifyAccessToken(token);

    await assertActiveSocketSession(identity);

    socket.data.identity = identity;

    socket.data.lastSubscriptionAt = 0;

    socket.data.subscriptionInProgress = false;

    next();
  } catch {
    next(new Error("SOCKET_AUTHENTICATION_FAILED"));
  }
}