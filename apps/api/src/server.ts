import http from "node:http";
import { Server as SocketIOServer } from "socket.io";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { runMigrations } from "./db/migrate.js";
import { createPool } from "./db/pool.js";
import { logger } from "./lib/logger.js";

async function main() {
  const pool = createPool();
  await runMigrations(pool);

  const app = createApp({ pool });
  const httpServer = http.createServer(app);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: [env.WEB_URL, "http://127.0.0.1:5173", "http://localhost:5173"],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    logger.info("Socket connected", { socketId: socket.id });
    socket.on("disconnect", () => {
      logger.info("Socket disconnected", { socketId: socket.id });
    });
  });

  httpServer.listen(env.PORT, () => {
    logger.info(`MistriBhai API listening on http://127.0.0.1:${env.PORT}`);
  });

  const shutdown = async () => {
    logger.info("Shutting down MistriBhai API...");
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
