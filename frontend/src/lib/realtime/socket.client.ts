import { io, type Socket } from "socket.io-client";
import { env } from "@/lib/env";
import type {
  ServerToClientEvents,
  ClientToServerEvents,
} from "./realtime.types";
export type WorkSphereSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;
export function createRealtimeSocket(
  accessToken: string
): WorkSphereSocket {
  return io(new URL(env.API_BASE_URL).origin, {
    path: "/socket.io",
    auth: {
      accessToken,
    },
    autoConnect: false,
    forceNew: true,
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    timeout: 10000,
  });
}
