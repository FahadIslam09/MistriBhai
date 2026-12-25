const REDACTED_KEYS = new Set([
  "password",
  "newpassword",
  "currentpassword",
  "code",
  "startcode",
  "finishcode",
  "otp",
  "address",
  "token",
  "secret",
  "authorization",
  "cookie",
]);

function sanitize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitize(val);
      }
    }
    return out;
  }
  return value;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    if (meta) {
      console.log(`[INFO] ${message}`, JSON.stringify(sanitize(meta)));
    } else {
      console.log(`[INFO] ${message}`);
    }
  },
  warn(message: string, meta?: Record<string, unknown>) {
    if (process.env.NODE_ENV === "test") return;
    if (meta) {
      console.warn(`[WARN] ${message}`, JSON.stringify(sanitize(meta)));
    } else {
      console.warn(`[WARN] ${message}`);
    }
  },
  error(message: string, meta?: Record<string, unknown>) {
    if (meta) {
      console.error(`[ERROR] ${message}`, JSON.stringify(sanitize(meta)));
    } else {
      console.error(`[ERROR] ${message}`);
    }
  },
};
