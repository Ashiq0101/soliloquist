import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const RATE_LIMIT_PER_MIN = parseInt(
  process.env.RATE_LIMIT_PER_MIN ?? "10",
  10
);

const ratelimit = new Ratelimit({
  redis: Redis.fromEnv(),
  limiter: Ratelimit.slidingWindow(RATE_LIMIT_PER_MIN, "1 m"),
  analytics: false,
  prefix: "soliloquist",
});

/**
 * Check rate limit for a given identifier (user ID or IP address).
 * Returns { success: true } if the request is allowed.
 * Returns { success: false, retryAfter } if the limit is exceeded.
 */
export async function checkRateLimit(identifier: string): Promise<{
  success: boolean;
  remaining: number;
  retryAfter?: number;
}> {
  const { success, remaining, reset } = await ratelimit.limit(identifier);
  if (!success) {
    const retryAfter = Math.ceil((reset - Date.now()) / 1000);
    return { success: false, remaining: 0, retryAfter };
  }
  return { success: true, remaining };
}
