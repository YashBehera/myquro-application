import { Request, Response, NextFunction } from "express";
import { getClientIp } from "../lib/getIpAddress.js";

/**
 * Sets baseline HTTP security headers across all API responses.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  next();
}

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
}

/**
 * In-memory fixed-window IP rate limiter with periodic cleanup.
 */
export function createRateLimiter({
  windowMs,
  max,
  keyPrefix,
  message = "Too many requests. Please try again later.",
}: RateLimitOptions) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  const pruneInterval = setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(k);
      }
    }
  }, Math.max(windowMs, 60_000));
  if (typeof pruneInterval.unref === "function") {
    pruneInterval.unref();
  }

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req) || req.ip || "unknown";
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    existing.count += 1;
    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      return res.status(429).json({ message });
    }

    return next();
  };
}
