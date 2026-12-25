import type { Pool } from "pg";
import { DEFAULT_APP_SETTINGS, type AppSettingsDto } from "@mistribhai/shared";

export async function getAppSettings(pool: Pool): Promise<AppSettingsDto> {
  const res = await pool.query<{ key: string; value: unknown }>(
    "SELECT key, value FROM app_settings"
  );
  const map = new Map<string, unknown>();
  for (const row of res.rows) {
    map.set(row.key, row.value);
  }

  const readNum = (key: keyof AppSettingsDto, fallback: number): number => {
    const raw = map.get(key);
    const num = typeof raw === "number" ? raw : Number(raw);
    return Number.isFinite(num) ? num : fallback;
  };

  return {
    visitFeeTk: readNum("visitFeeTk", DEFAULT_APP_SETTINGS.visitFeeTk),
    commissionRate: readNum("commissionRate", DEFAULT_APP_SETTINGS.commissionRate),
    phase1WaitMinutes: readNum("phase1WaitMinutes", DEFAULT_APP_SETTINGS.phase1WaitMinutes),
    emailCodeLength: readNum("emailCodeLength", DEFAULT_APP_SETTINGS.emailCodeLength),
    emailCodeTtlMinutes: readNum("emailCodeTtlMinutes", DEFAULT_APP_SETTINGS.emailCodeTtlMinutes),
    emailCodeMaxAttempts: readNum("emailCodeMaxAttempts", DEFAULT_APP_SETTINGS.emailCodeMaxAttempts),
    emailCodeResendSeconds: readNum(
      "emailCodeResendSeconds",
      DEFAULT_APP_SETTINGS.emailCodeResendSeconds
    ),
    demoPhoneCodeLength: readNum("demoPhoneCodeLength", DEFAULT_APP_SETTINGS.demoPhoneCodeLength),
    demoPhoneCodeTtlMinutes: readNum(
      "demoPhoneCodeTtlMinutes",
      DEFAULT_APP_SETTINGS.demoPhoneCodeTtlMinutes
    ),
    demoPhoneCodeMaxAttempts: readNum(
      "demoPhoneCodeMaxAttempts",
      DEFAULT_APP_SETTINGS.demoPhoneCodeMaxAttempts
    ),
    jobCodeLength: readNum("jobCodeLength", DEFAULT_APP_SETTINGS.jobCodeLength),
    jobCodeMaxAttempts: readNum("jobCodeMaxAttempts", DEFAULT_APP_SETTINGS.jobCodeMaxAttempts),
    reviewPeriodDays: readNum("reviewPeriodDays", DEFAULT_APP_SETTINGS.reviewPeriodDays),
  };
}
