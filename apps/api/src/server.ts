import http from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { Server as SocketIOServer } from "socket.io";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { runMigrations } from "./db/migrate.js";
import { createPool } from "./db/pool.js";
import { createAuth } from "./lib/auth.js";
import { expireOverdueJobs } from "./lib/deadline-sweeper.js";
import { logger } from "./lib/logger.js";
import { createSocketRealtimeHub } from "./lib/realtime.js";

async function main() {
  const pool = createPool();
  await runMigrations(pool);
  const auth = createAuth(pool);

  const httpServer = http.createServer();

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: [env.WEB_URL, "http://127.0.0.1:5173", "http://localhost:5173"],
      credentials: true,
    },
  });

  // Authenticate Socket.IO connections with Better Auth session cookie
  io.use(async (socket, next) => {
    try {
      const session = await auth.api.getSession({
        headers: fromNodeHeaders(socket.handshake.headers),
      });
      if (!session?.user?.id) {
        return next(new Error("UNAUTHORIZED"));
      }
      socket.data.userId = session.user.id;
      return next();
    } catch {
      return next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(`user:${userId}`);
    logger.info("Socket connected", { userId });

    socket.on("job:subscribe", async (jobId: unknown) => {
      if (typeof jobId !== "string" || !/^[0-9a-f-]{36}$/i.test(jobId)) return;
      // Only allow subscribing to jobs this user participates in
      const check = await pool.query<{ ok: number }>(
        `SELECT 1 AS ok
         FROM jobs j
         WHERE j.id = $1
           AND (
             j.customer_id = $2
             OR j.electrician_id = $2
             OR EXISTS (SELECT 1 FROM job_offers jo WHERE jo.job_id = j.id AND jo.electrician_id = $2)
           )
         LIMIT 1`,
        [jobId, userId]
      );
      if (check.rows[0]) {
        void socket.join(`job:${jobId}`);
      }
    });

    socket.on("job:unsubscribe", (jobId: unknown) => {
      if (typeof jobId === "string") {
        void socket.leave(`job:${jobId}`);
      }
    });
  });

  const realtime = createSocketRealtimeHub(io);
  const app = createApp({ pool, realtime });
  httpServer.on("request", app);

  // Sweep overdue searching deadlines on startup and every 5 seconds (A4.4)
  await expireOverdueJobs(pool, realtime);
  const sweepTimer = setInterval(() => {
    expireOverdueJobs(pool, realtime).catch((err) => {
      logger.error("Deadline sweep failed", {
        message: err instanceof Error ? err.message : String(err),
      });
    });
  }, 5000);

  httpServer.listen(env.PORT, () => {
    logger.info(`MistriBhai API listening on http://127.0.0.1:${env.PORT}`);
  });

  const shutdown = async () => {
    logger.info("Shutting down MistriBhai API...");
    clearInterval(sweepTimer);
    io.close();
    httpServer.close();
    await pool.end();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  logger.error("Failed to start MistriBhai API", {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
