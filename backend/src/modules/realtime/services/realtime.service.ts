import { Server } from "socket.io";

import type {
  Server as HttpServer,
} from "node:http";

import {
  createRedisConnection,
} from "../../../config/redis";

import {
  REALTIME_CONFIG,
  getProjectRoom,
} from "../config/realtime.config";

import {
  authenticateSocket,
} from "../middlewares/socket-auth.middleware";

import {
  authorizeSocketProject,
} from "./socket-access.service";

import {
  projectSubscriptionSchema,
  realtimeEventSchema,
} from "../types/realtime.types";

import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
} from "../types/realtime.types";

export function createRealtimeServer(
  httpServer: HttpServer
) {
  const subscriber =
    createRedisConnection("worker");

  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    InterServerEvents,
    SocketData
  >(httpServer, {
    path: REALTIME_CONFIG.PATH,

    cors: {
      origin: [
        ...REALTIME_CONFIG.ALLOWED_ORIGINS,
      ],

      methods: ["GET", "POST"],
    },

    allowRequest: (request, callback) => {
      const origin = request.headers.origin;

      const allowed =
        !origin ||
        REALTIME_CONFIG.ALLOWED_ORIGINS.some(
          (item) => item === origin
        );

      callback(null, allowed);
    },

    maxHttpBufferSize:
      REALTIME_CONFIG.MAX_MESSAGE_BYTES,

    pingInterval:
      REALTIME_CONFIG.PING_INTERVAL_MS,

    pingTimeout:
      REALTIME_CONFIG.PING_TIMEOUT_MS,
  });

  io.use((socket, next) => {
    void authenticateSocket(socket, next);
  });

  // ========================================
  // Handle authenticated connections
  // ========================================

  io.on("connection", (socket) => {
    const expiresIn = Math.max(
      0,
      socket.data.identity.expiresAt * 1000 -
        Date.now()
    );

    const expirationTimer = setTimeout(() => {
      socket.disconnect(true);
    }, expiresIn);

    // Subscribe to an authorized project

    socket.on(
      "project:subscribe",
      async (input, callback) => {
        if (typeof callback !== "function") {
          return;
        }

        const parsed =
          projectSubscriptionSchema.safeParse(input);

        if (!parsed.success) {
          callback({
            success: false,
            code: "INVALID_SUBSCRIPTION",
          });

          return;
        }

        const now = Date.now();

        if (
          socket.data.subscriptionInProgress ||
          now - socket.data.lastSubscriptionAt <
            REALTIME_CONFIG.SUBSCRIPTION_INTERVAL_MS
        ) {
          callback({
            success: false,
            code: "SUBSCRIPTION_RATE_LIMITED",
          });

          return;
        }

        socket.data.lastSubscriptionAt = now;

        socket.data.subscriptionInProgress = true;

        try {
          await authorizeSocketProject(
            socket.data.identity,
            parsed.data
          );

          if (!socket.connected) {
            return;
          }

          const room = getProjectRoom(
            parsed.data.organizationId,
            parsed.data.projectId
          );

          if (
            !socket.rooms.has(room) &&
            socket.rooms.size - 1 >=
              REALTIME_CONFIG.MAX_ROOMS_PER_SOCKET
          ) {
            callback({
              success: false,
              code: "ROOM_LIMIT_EXCEEDED",
            });

            return;
          }

          await socket.join(room);

          callback({
            success: true,
          });
        } catch {
          callback({
            success: false,
            code: "PROJECT_ACCESS_DENIED",
          });
        } finally {
          socket.data.subscriptionInProgress = false;
        }
      }
    );

    // Unsubscribe from a project

    socket.on(
      "project:unsubscribe",
      async (input, callback) => {
        if (typeof callback !== "function") {
          return;
        }

        const parsed =
          projectSubscriptionSchema.safeParse(input);

        if (!parsed.success) {
          callback({
            success: false,
            code: "INVALID_SUBSCRIPTION",
          });

          return;
        }

        try {
          await socket.leave(
            getProjectRoom(
              parsed.data.organizationId,
              parsed.data.projectId
            )
          );

          callback({
            success: true,
          });
        } catch {
          callback({
            success: false,
            code: "UNSUBSCRIBE_FAILED",
          });
        }
      }
    );

    socket.on("disconnect", () => {
      clearTimeout(expirationTimer);
    });
  });

  // ========================================
  // Redis event handling
  // ========================================

  async function dispatchEvent(
    channel: string,
    message: string
  ): Promise<void> {
    if (
      channel !== REALTIME_CONFIG.REDIS_CHANNEL ||
      Buffer.byteLength(message, "utf8") >
        REALTIME_CONFIG.MAX_MESSAGE_BYTES
    ) {
      return;
    }

    let input: unknown;

    try {
      input = JSON.parse(message);
    } catch {
      return;
    }

    const parsed =
      realtimeEventSchema.safeParse(input);

    if (!parsed.success) {
      return;
    }

    const event = parsed.data;

    const room = getProjectRoom(
      event.organizationId,
      event.projectId
    );

    const sockets = await io.in(room).fetchSockets();

    for (const socket of sockets) {
      try {
        // Revalidate authorization before delivery

        await authorizeSocketProject(
          socket.data.identity,
          {
            organizationId: event.organizationId,
            projectId: event.projectId,
          }
        );

        socket.emit("project:event", event);
      } catch {
        await socket.leave(room);
      }
    }
  }

  subscriber.on(
    "message",
    (channel, message) => {
      void dispatchEvent(channel, message).catch(
        () => {
          console.error(
            "Realtime event dispatch failed."
          );
        }
      );
    }
  );

  async function start(): Promise<void> {
    await subscriber.subscribe(
      REALTIME_CONFIG.REDIS_CHANNEL
    );

    console.log("Realtime Redis subscriber ready.");
  }

  async function close(): Promise<void> {
    subscriber.disconnect();

    await new Promise<void>((resolve) => {
      io.close(() => {
        resolve();
      });
    });

    console.log("Realtime server closed.");
  }

  return {
    io,
    start,
    close,
  };
}