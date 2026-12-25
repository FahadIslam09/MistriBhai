import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, ".pgdata");
const logFile = path.join(dataDir, "postgres.log");
const port = process.env.LOCAL_PG_PORT || "5433";

function findPgBin() {
  if (process.env.PG_BIN && fs.existsSync(path.join(process.env.PG_BIN, "pg_ctl.exe"))) {
    return process.env.PG_BIN;
  }
  const candidates = [
    "C:\\Program Files\\PostgreSQL\\17\\bin",
    "C:\\Program Files\\PostgreSQL\\16\\bin",
    "C:\\Program Files\\PostgreSQL\\15\\bin",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "pg_ctl.exe"))) {
      return candidate;
    }
  }
  throw new Error(
    "PostgreSQL bin directory not found. Install PostgreSQL 16 or set PG_BIN environment variable, or use Docker (`docker compose up -d`)."
  );
}

const pgBin = findPgBin();
const exe = (name) => path.join(pgBin, process.platform === "win32" ? `${name}.exe` : name);

function run(bin, args, opts = {}) {
  return execFileSync(exe(bin), args, { stdio: "inherit", ...opts });
}

function isRunning() {
  try {
    execFileSync(exe("pg_ctl"), ["-D", dataDir, "status"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function ensureDatabase(dbName) {
  const existing = execFileSync(
    exe("psql"),
    [
      "-h",
      "127.0.0.1",
      "-p",
      port,
      "-U",
      "postgres",
      "-tAc",
      `SELECT 1 FROM pg_database WHERE datname = '${dbName}'`,
    ],
    { encoding: "utf8" }
  ).trim();

  if (existing !== "1") {
    console.log(`Creating database '${dbName}'...`);
    run("createdb", ["-h", "127.0.0.1", "-p", port, "-U", "postgres", dbName]);
  } else {
    console.log(`Database '${dbName}' already exists.`);
  }
}

const cmd = process.argv[2] || "status";

if (cmd === "init") {
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    fs.mkdirSync(dataDir, { recursive: true });
    console.log(`Initializing project-local PostgreSQL cluster in ${dataDir}...`);
    run("initdb", [
      "-D",
      dataDir,
      "-U",
      "postgres",
      "-A",
      "trust",
      "--encoding=UTF8",
      "--locale=C",
    ]);
    fs.appendFileSync(
      path.join(dataDir, "postgresql.conf"),
      `\nlisten_addresses = '127.0.0.1'\nport = ${port}\n`
    );
  } else {
    console.log("Local PostgreSQL cluster already initialized.");
  }

  if (!isRunning()) {
    console.log(`Starting local PostgreSQL on 127.0.0.1:${port}...`);
    run("pg_ctl", ["-D", dataDir, "-l", logFile, "-w", "start"]);
  }

  ensureDatabase("mistribhai");
  ensureDatabase("mistribhai_test");
  console.log(`Local PostgreSQL ready at postgresql://postgres@127.0.0.1:${port}/mistribhai`);
} else if (cmd === "start") {
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.error("Cluster not initialized yet. Run `pnpm db:local:init` first.");
    process.exit(1);
  }
  if (isRunning()) {
    console.log(`Local PostgreSQL is already running on 127.0.0.1:${port}.`);
  } else {
    console.log(`Starting local PostgreSQL on 127.0.0.1:${port}...`);
    run("pg_ctl", ["-D", dataDir, "-l", logFile, "-w", "start"]);
  }
  ensureDatabase("mistribhai");
  ensureDatabase("mistribhai_test");
} else if (cmd === "run") {
  if (!fs.existsSync(path.join(dataDir, "PG_VERSION"))) {
    console.error("Cluster not initialized yet. Run `pnpm db:local:init` first.");
    process.exit(1);
  }
  console.log(`Running local PostgreSQL in foreground on 127.0.0.1:${port}...`);
  run("postgres", ["-D", dataDir]);
} else if (cmd === "stop") {
  if (!isRunning()) {
    console.log("Local PostgreSQL is not running.");
  } else {
    run("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"]);
  }
} else if (cmd === "status") {
  console.log(isRunning() ? `Running on 127.0.0.1:${port}` : "Stopped");
} else {
  console.error(`Unknown command: ${cmd}. Use init, start, stop, or status.`);
  process.exit(1);
}
