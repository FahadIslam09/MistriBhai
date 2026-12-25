import rateLimit from "express-rate-limit";
import type { RequestHandler } from "express";
import { apiTextBn } from "../i18n/bn.js";

const noopMiddleware: RequestHandler = (_req, _res, next) => next();

export function createRateLimiter(options: {
  windowMs: number;
  limit: number;
  disabled?: boolean;
}): RequestHandler {
  if (options.disabled) {
    return noopMiddleware;
  }
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: apiTextBn.common.rateLimited },
  });
}
