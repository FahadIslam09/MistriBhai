import { betterAuth } from "better-auth";
import type { Pool } from "pg";
import { env } from "../config/env.js";

export function createAuth(pool: Pool) {
  return betterAuth({
    database: pool,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: [env.WEB_URL, env.API_URL],
    advanced: {
      useSecureCookies: env.BETTER_AUTH_URL.startsWith("https://"),
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      requireEmailVerification: false,
      autoSignIn: true,
    },
    session: {
      // 30 days on the same device (Step 2)
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: {
        enabled: false,
      },
    },
    user: {
      additionalFields: {
        phone: {
          type: "string",
          required: false,
          defaultValue: "",
          input: true,
        },
        phoneDemoVerified: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: false,
        },
        role: {
          type: "string",
          required: false,
          defaultValue: "customer",
          input: false,
        },
        status: {
          type: "string",
          required: false,
          defaultValue: "active",
          input: false,
        },
      },
    },
  });
}

export type AppAuth = ReturnType<typeof createAuth>;
