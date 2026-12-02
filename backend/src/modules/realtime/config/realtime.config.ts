import { env } from "../../../config/env";

export const REALTIME_CONFIG = {
  PATH: "/socket.io",

  REDIS_CHANNEL:
    `worksphere-${env.NODE_ENV}:realtime:events`,

  MAX_ROOMS_PER_SOCKET: 20,

  MAX_MESSAGE_BYTES: 16384,

  PING_INTERVAL_MS: 25000,

  PING_TIMEOUT_MS: 20000,

  SUBSCRIPTION_INTERVAL_MS: 500,

  ALLOWED_ORIGINS: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ],
} as const;

export function getProjectRoom(
  organizationId: string,
  projectId: string
): string {
  return `organization:${organizationId}:project:${projectId}`;
}