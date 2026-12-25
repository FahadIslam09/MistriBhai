import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { createApp } from "../app.js";
import { env } from "../config/env.js";
import { runMigrations } from "../db/migrate.js";
import { createPool } from "../db/pool.js";
import { seedDatabase } from "../db/seed.js";
import type { EmailMessage } from "../lib/email.js";

function extractSixDigitCode(text: string): string {
  const match = text.match(/\b(\d{6})\b/);
  if (!match?.[1]) {
    throw new Error(`No 6-digit code found in email: ${text}`);
  }
  return match[1];
}

describe("Step 2: Accounts, email OTP, password reset, and demo phone verification", () => {
  let pool: Pool;
  let sentEmails: EmailMessage[];
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    pool = createPool(env.TEST_DATABASE_URL);
    await runMigrations(pool);
    await seedDatabase(pool);
  });

  beforeEach(async () => {
    sentEmails = [];
    // Remove non-sample test data before each test
    await pool.query(`DELETE FROM jobs`);
    await pool.query(
      `DELETE FROM "user" WHERE "id" <> 'sample-electrician-rahim-uddin'`
    );
    await pool.query(`DELETE FROM verification_codes`);

    app = createApp({
      pool,
      emailSender: {
        async send(message) {
          sentEmails.push(message);
        },
      },
      disableRateLimits: true,
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  it("registers a customer, blocks role escalation, corrects email, enforces resend cooldown, verifies, logs out, and logs in", async () => {
    const agent = request.agent(app);

    // Attempt role escalation during registration — must still become customer
    const regRes = await agent.post("/api/auth/register").send({
      name: "আরিফ রহমান",
      email: "arif.typo@example.com",
      phone: "০১৭১২৩৪৫৬৭৮",
      password: "Password123!",
      role: "admin",
      status: "suspended",
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe("customer");
    expect(regRes.body.user.status).toBe("active");
    expect(regRes.body.user.phone).toBe("01712345678");
    expect(regRes.body.user.emailVerified).toBe(false);
    expect(regRes.body.requiresEmailVerification).toBe(true);
    expect(sentEmails).toHaveLength(1);

    // Immediate resend should be refused due to 60s cooldown
    const resendTooFast = await agent.post("/api/auth/resend-email-code").send({});
    expect(resendTooFast.status).toBe(429);

    // Correct email before verifying
    const correctRes = await agent.post("/api/auth/correct-email").send({
      email: "arif.correct@example.com",
    });
    expect(correctRes.status).toBe(200);
    expect(correctRes.body.user.email).toBe("arif.correct@example.com");
    expect(sentEmails).toHaveLength(2);
    expect(sentEmails[1]?.to).toBe("arif.correct@example.com");

    const code = extractSixDigitCode(sentEmails[1]!.text);

    // Verify using Bangla digits (should work)
    const banglaCode = code.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]!);
    const verifyRes = await agent.post("/api/auth/verify-email").send({
      code: banglaCode,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.user.emailVerified).toBe(true);

    // Log out
    const logoutRes = await agent.post("/api/auth/logout");
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get("/api/auth/me");
    expect(meAfterLogout.body.user).toBeNull();

    // Log in again
    const loginRes = await agent.post("/api/auth/login").send({
      email: "arif.correct@example.com",
      password: "Password123!",
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe("arif.correct@example.com");
    expect(loginRes.body.requiresEmailVerification).toBe(false);
  });

  it("shows identical error for wrong email and wrong password, and flags unverified user on login", async () => {
    const regAgent = request.agent(app);
    await regAgent.post("/api/auth/register").send({
      name: "সাদিয়া ইসলাম",
      email: "sadia@example.com",
      phone: "01811223344",
      password: "Password123!",
    });

    const wrongEmailRes = await request(app).post("/api/auth/login").send({
      email: "nobody@example.com",
      password: "Password123!",
    });
    const wrongPassRes = await request(app).post("/api/auth/login").send({
      email: "sadia@example.com",
      password: "WrongPassword999!",
    });

    expect(wrongEmailRes.status).toBe(401);
    expect(wrongPassRes.status).toBe(401);
    expect(wrongEmailRes.body.error).toBe(wrongPassRes.body.error);

    // Unverified login succeeds with requiresEmailVerification: true
    const unverifiedLogin = await request(app).post("/api/auth/login").send({
      email: "sadia@example.com",
      password: "Password123!",
    });
    expect(unverifiedLogin.status).toBe(200);
    expect(unverifiedLogin.body.requiresEmailVerification).toBe(true);
  });

  it("refuses expired, wrong, and overused email verification codes", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "নাবিল হাসান",
      email: "nabil@example.com",
      phone: "01911223344",
      password: "Password123!",
    });
    const validCode = extractSixDigitCode(sentEmails[0]!.text);
    const wrongCode = validCode === "000000" ? "111111" : "000000";

    // 4 wrong attempts -> CODE_INVALID
    for (let i = 0; i < 4; i++) {
      const res = await agent.post("/api/auth/verify-email").send({ code: wrongCode });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("CODE_INVALID");
    }

    // 5th wrong attempt -> CODE_TOO_MANY_ATTEMPTS
    const fifth = await agent.post("/api/auth/verify-email").send({ code: wrongCode });
    expect(fifth.status).toBe(429);
    expect(fifth.body.code).toBe("CODE_TOO_MANY_ATTEMPTS");

    // Even the real code is now refused because max attempts were reached
    const afterLock = await agent.post("/api/auth/verify-email").send({ code: validCode });
    expect(afterLock.status).toBe(429);
    expect(afterLock.body.code).toBe("CODE_TOO_MANY_ATTEMPTS");

    // Backdate created_at so resend works, issue a new code, then force-expire it
    await pool.query(
      `UPDATE verification_codes SET created_at = NOW() - INTERVAL '5 minutes'`
    );
    const resendRes = await agent.post("/api/auth/resend-email-code").send({});
    expect(resendRes.status).toBe(200);
    const newCode = extractSixDigitCode(sentEmails[1]!.text);

    await pool.query(
      `UPDATE verification_codes SET expires_at = NOW() - INTERVAL '1 minute' WHERE consumed_at IS NULL`
    );
    const expiredRes = await agent.post("/api/auth/verify-email").send({ code: newCode });
    expect(expiredRes.status).toBe(400);
    expect(expiredRes.body.code).toBe("CODE_EXPIRED");
  });

  it("handles forgot-password without revealing whether email exists, and resets password cleanly", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "মেহেদী হাসান",
      email: "mehedi@example.com",
      phone: "01611223344",
      password: "OldPassword123!",
    });
    const verifyCode = extractSixDigitCode(sentEmails[0]!.text);
    await agent.post("/api/auth/verify-email").send({ code: verifyCode });

    const unknownRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "not-registered@example.com" });
    const knownRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({ email: "mehedi@example.com" });

    expect(unknownRes.status).toBe(200);
    expect(knownRes.status).toBe(200);
    expect(unknownRes.body.message).toBe(knownRes.body.message);
    expect(sentEmails).toHaveLength(2);

    const resetCode = extractSixDigitCode(sentEmails[1]!.text);
    const resetRes = await request(app).post("/api/auth/reset-password").send({
      email: "mehedi@example.com",
      code: resetCode,
      newPassword: "NewPassword456!",
    });
    expect(resetRes.status).toBe(200);

    // Old password fails, new password succeeds
    const oldLogin = await request(app).post("/api/auth/login").send({
      email: "mehedi@example.com",
      password: "OldPassword123!",
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app).post("/api/auth/login").send({
      email: "mehedi@example.com",
      password: "NewPassword456!",
    });
    expect(newLogin.status).toBe(200);
  });

  it("updates profile, verifies demo phone, clears demo verified mark when phone changes, and changes password", async () => {
    const agent = request.agent(app);
    await agent.post("/api/auth/register").send({
      name: "রুমা বেগম",
      email: "ruma@example.com",
      phone: "01799887766",
      password: "Password123!",
    });
    const emailCode = extractSixDigitCode(sentEmails[0]!.text);
    await agent.post("/api/auth/verify-email").send({ code: emailCode });

    // Request demo phone code
    const phoneReq = await agent.post("/api/profile/demo-phone/request");
    expect(phoneReq.status).toBe(200);
    expect(phoneReq.body.mode).toBe("demo");
    expect(phoneReq.body.displayCode).toMatch(/^\d{6}$/);
    expect(phoneReq.body.message).toContain("ডেমো মোড: এসএমএস চালু নেই। আপনার কোড:");

    // Wrong code refused
    const wrongPhoneCode =
      phoneReq.body.displayCode === "123456" ? "654321" : "123456";
    const badVerify = await agent
      .post("/api/profile/demo-phone/verify")
      .send({ code: wrongPhoneCode });
    expect(badVerify.status).toBe(400);

    // Valid code sets phoneDemoVerified = true
    const goodVerify = await agent
      .post("/api/profile/demo-phone/verify")
      .send({ code: phoneReq.body.displayCode });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.user.phoneDemoVerified).toBe(true);

    // Changing name ONLY keeps phoneDemoVerified = true
    const renameRes = await agent.patch("/api/profile").send({
      name: "রুমা আক্তার",
      phone: "01799887766",
    });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.user.name).toBe("রুমা আক্তার");
    expect(renameRes.body.user.phoneDemoVerified).toBe(true);

    // Changing phone number removes phoneDemoVerified
    const changePhoneRes = await agent.patch("/api/profile").send({
      name: "রুমা আক্তার",
      phone: "01855443322",
    });
    expect(changePhoneRes.status).toBe(200);
    expect(changePhoneRes.body.user.phone).toBe("01855443322");
    expect(changePhoneRes.body.user.phoneDemoVerified).toBe(false);

    // Change password in profile
    const changePwRes = await agent.post("/api/profile/change-password").send({
      currentPassword: "Password123!",
      newPassword: "UpdatedPass789!",
    });
    expect(changePwRes.status).toBe(200);

    const loginWithUpdated = await request(app).post("/api/auth/login").send({
      email: "ruma@example.com",
      password: "UpdatedPass789!",
    });
    expect(loginWithUpdated.status).toBe(200);
  });

  it("allows the seeded sample electrician to log in with Better Auth", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: env.SAMPLE_ELECTRICIAN_EMAIL,
      password: env.SAMPLE_ELECTRICIAN_PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("electrician");
    expect(res.body.user.name).toBe("রহিম উদ্দিন");
    expect(res.body.requiresEmailVerification).toBe(false);
  });
});
