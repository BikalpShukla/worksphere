import Redis from "ioredis";
import {
  getRedisOptions,
} from "../../../config/redis";
import {
  env,
} from "../../../config/env";
import {
  REALTIME_CONFIG,
} from "../config/realtime.config";
import {
  realtimeEventSchema,
} from "../types/realtime.types";
export function createRealtimePublisher() {
  const redis = new Redis({
    ...getRedisOptions("producer"),
    commandTimeout: env.REDIS_CONNECT_TIMEOUT_MS,
    retryStrategy: () => null,
  });
  redis.on("error", () => {
    console.error("Realtime Redis publisher error.");
  });
  let connecting: Promise<void> | undefined;
  let closed = false;
  async function ensureReady(): Promise<void> {
    if (closed) {
      throw new Error("REALTIME_PUBLISHER_CLOSED");
    }
    if (redis.status === "ready") {
      return;
    }
    if (!connecting) {
      connecting = (async () => {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            redis.connect(),
            new Promise<never>((_, reject) => {
              timeout = setTimeout(() => {
                reject(
                  new Error("REALTIME_CONNECTION_TIMEOUT")
                );
              }, env.REDIS_CONNECT_TIMEOUT_MS);
            }),
          ]);
        } catch {
          redis.disconnect();
          throw new Error(
            "REALTIME_CONNECTION_FAILED"
          );
        } finally {
          if (timeout !== undefined) {
            clearTimeout(timeout);
          }
        }
      })().finally(() => {
        connecting = undefined;
      });
    }
    await connecting;
  }
  async function publish(
    input: unknown
  ): Promise<number> {
    const event = realtimeEventSchema.parse(input);
    const message = JSON.stringify(event);
    if (
      Buffer.byteLength(message, "utf8") >
      REALTIME_CONFIG.MAX_MESSAGE_BYTES
    ) {
      throw new Error("REALTIME_MESSAGE_TOO_LARGE");
    }
    await ensureReady();
    try {
      return await redis.publish(
        REALTIME_CONFIG.REDIS_CHANNEL,
        message
      );
    } catch {
      redis.disconnect();
      throw new Error(
        "REALTIME_PUBLISH_FAILED"
      );
    }
  }
  async function close(): Promise<void> {
    closed = true;
    redis.disconnect();
    await connecting?.catch(() => undefined);
  }
  return {
    publish,
    close,
  };
}
