import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, "../../../../.env");
dotenv.config({ path: rootEnvPath });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().min(1).default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres@127.0.0.1:5433/mistribhai"),
  TEST_DATABASE_URL: z
    .string()
    .min(1)
    .default("postgresql://postgres@127.0.0.1:5433/mistribhai_test"),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(30).default(8),
  UPLOADS_DIR: z.string().optional().default(""),
  SWEEP_INTERVAL_MS: z.coerce.number().int().min(1000).default(15_000),
  WEB_URL: z.string().url().default("http://localhost:5173"),
  API_URL: z.string().url().default("http://localhost:4000"),
  BETTER_AUTH_URL: z.string().url().default("http://localhost:4000"),
  BETTER_AUTH_SECRET: z
    .string()
    .min(16)
    .default("mistribhai-dev-fallback-secret-change-me-in-env"),
  SAMPLE_ELECTRICIAN_EMAIL: z
    .string()
    .email()
    .default("rahim.demo@mistribhai.local"),
  SAMPLE_ELECTRICIAN_PASSWORD: z
    .string()
    .min(8)
    .default("DemoElectrician123!"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("MistriBhai <no-reply@mistribhai.local>"),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(overrides?: Partial<Record<string, string>>): AppEnv {
  return envSchema.parse({
    ...process.env,
    ...overrides,
  });
}

export const env = loadEnv();
