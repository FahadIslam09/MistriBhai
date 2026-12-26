import { execSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

async function waitForUrl(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    try {
      execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
    } catch {
      // already gone
    }
  } else {
    child.kill("SIGTERM");
  }
}

function runAsync(command, args, options) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, options);
    proc.on("error", reject);
    proc.on("exit", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const emailLogPath = path.join(
    os.tmpdir(),
    `mistribhai-e2e-emails-${Date.now()}.log`
  );
  const emailLogFd = fs.openSync(emailLogPath, "a");

  console.log("1. Resetting demo database to a clean state...");
  execSync("pnpm demo:reset", { cwd: rootDir, stdio: "inherit" });

  console.log("2. Starting MistriBhai API and Web server for E2E...");
  const apiProc = spawn(process.execPath, ["apps/api/dist/server.js"], {
    cwd: rootDir,
    env: {
      ...process.env,
      NODE_ENV: "development",
      SMTP_HOST: "",
      SMTP_USER: "",
      SMTP_PASS: "",
    },
    stdio: ["ignore", emailLogFd, "inherit"],
  });

  const webProc = spawn(
    process.platform === "win32" ? "cmd.exe" : "pnpm",
    process.platform === "win32"
      ? ["/c", "pnpm --filter @mistribhai/web dev"]
      : ["--filter", "@mistribhai/web", "dev"],
    {
      cwd: rootDir,
      env: process.env,
      stdio: ["ignore", "ignore", "inherit"],
    }
  );

  let exitCode = 1;
  try {
    await waitForUrl("http://127.0.0.1:4000/api/health", 25_000);
    await waitForUrl("http://localhost:5173/api/health", 25_000);

    console.log("3. Running Playwright end-to-end journey test...");
    exitCode = await runAsync(
      process.platform === "win32" ? "cmd.exe" : "pnpm",
      process.platform === "win32"
        ? ["/c", "pnpm exec playwright test"]
        : ["exec", "playwright", "test"],
      {
        cwd: rootDir,
        stdio: "inherit",
        env: {
          ...process.env,
          E2E_EMAIL_LOG_PATH: emailLogPath,
        },
      }
    );
  } finally {
    killTree(webProc);
    killTree(apiProc);
    try {
      fs.closeSync(emailLogFd);
      fs.unlinkSync(emailLogPath);
    } catch {
      // ignore
    }
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error("E2E runner failed:", err);
  process.exit(1);
});
