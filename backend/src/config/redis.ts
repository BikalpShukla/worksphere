import Redis from "ioredis";
import { env } from "./env";

export type RedisConnectionType =
  | "producer"
  | "worker";

// Redis connection configuration

export function getRedisOptions(
  type: RedisConnectionType
) {
  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,

    ...(env.REDIS_PASSWORD
      ? { password: env.REDIS_PASSWORD }
      : {}),

    connectTimeout: env.REDIS_CONNECT_TIMEOUT_MS,

    maxRetriesPerRequest:
      type === "worker" ? null : 1,

    enableReadyCheck: true,

    enableOfflineQueue: type === "worker",

    lazyConnect: true,

    retryStrategy(attempt: number) {
      return Math.min(attempt * 200, 3000);
    },
  };
}

// Create independent Redis connection

export function createRedisConnection(
  type: RedisConnectionType
): Redis {
  const connection = new Redis(
    getRedisOptions(type)
  );

  connection.on("error", () => {
    console.error(
      `Redis ${type} connection error.`
    );
  });

  return connection;
}

// Redis health check

export async function checkRedisHealth(): Promise<boolean> {
  const connection =
    createRedisConnection("producer");

  let timeout:
    | ReturnType<typeof setTimeout>
    | undefined;

  try {
    return await Promise.race([
      (async () => {
        await connection.connect();

        return (
          (await connection.ping()) === "PONG"
        );
      })(),

      new Promise<boolean>((resolve) => {
        timeout = setTimeout(
          () => resolve(false),
          env.REDIS_CONNECT_TIMEOUT_MS
        );
      }),
    ]);
  } catch {
    return false;
  } finally {
    if (timeout !== undefined) {
      clearTimeout(timeout);
    }

    connection.disconnect();
  }
}