import fs from "node:fs";
import { defineConfig } from "@playwright/test";

const hasSystemChrome =
  fs.existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe") ||
  fs.existsSync("C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe");

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5173",
    ...(hasSystemChrome ? { channel: "chrome" } : {}),
    headless: true,
    trace: "retain-on-failure",
  },
});
