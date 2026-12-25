import cors from "cors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import helmet from "helmet";
import type { Pool } from "pg";
import type { HealthResponse } from "@mistribhai/shared";
import { env } from "./config/env.js";
import { checkDbHealth } from "./db/pool.js";
import { apiTextBn } from "./i18n/bn.js";
import { createAuth } from "./lib/auth.js";
import { createEmailSender, type EmailSender } from "./lib/email.js";
import { logger } from "./lib/logger.js";
import { attachSession } from "./middleware/auth.js";
import { createAuthRouter } from "./routes/auth.js";
import { createCatalogRouter } from "./routes/catalog.js";
import { createProfileRouter } from "./routes/profile.js";

export interface AppDependencies {
  pool: Pool;
  emailSender?: EmailSender;
  disableRateLimits?: boolean;
}

export function createApp({
  pool,
  emailSender = createEmailSender(),
  disableRateLimits = env.NODE_ENV === "test",
}: AppDependencies): Express {
  const app = express();
  const auth = createAuth(pool);

  app.set("trust proxy", 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "same-site" },
    })
  );

  app.use(
    cors({
      origin: [env.WEB_URL, "http://127.0.0.1:5173", "http://localhost:5173"],
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));

  // Attach authenticated user from Better Auth session cookie on every request
  app.use(attachSession(auth, pool));

  // Health check confirming API can reach PostgreSQL
  app.get("/api/health", async (_req: Request, res: Response) => {
    const dbOk = await checkDbHealth(pool);
    const body: HealthResponse = {
      ok: dbOk,
      service: "mistribhai-api",
      database: dbOk ? "connected" : "error",
      timestamp: new Date().toISOString(),
    };
    res.status(dbOk ? 200 : 503).json(body);
  });

  // Public catalog & active-job summary
  app.use("/api", createCatalogRouter({ pool, disableRateLimits }));

  // Auth & Profile routes
  app.use(
    "/api/auth",
    createAuthRouter({ pool, auth, emailSender, disableRateLimits })
  );
  app.use(
    "/api/profile",
    createProfileRouter({ pool, auth, disableRateLimits })
  );

  // 404 handler for unknown API routes
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: apiTextBn.common.notFound });
  });

  // Centralized error handler (never leaks stack traces or sensitive fields)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logger.error("Unhandled API error", {
      message: err instanceof Error ? err.message : "Unknown error",
    });
    res.status(500).json({ error: apiTextBn.common.serverError });
  });

  return app;
}
