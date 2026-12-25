import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const SAMPLE_ELECTRICIAN_EMAIL =
  process.env.SAMPLE_ELECTRICIAN_EMAIL || "rahim.demo@mistribhai.local";
const SAMPLE_ELECTRICIAN_PASSWORD =
  process.env.SAMPLE_ELECTRICIAN_PASSWORD || "DemoElectrician123!";
const EMAIL_LOG_PATH = process.env.E2E_EMAIL_LOG_PATH || "";

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth - window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}`).toBeLessThanOrEqual(2);
}

async function waitForLatestEmailOtp(recipientEmail: string): Promise<string> {
  if (!EMAIL_LOG_PATH) {
    throw new Error("E2E_EMAIL_LOG_PATH is not set; run via `pnpm test:e2e`.");
  }
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if (fs.existsSync(EMAIL_LOG_PATH)) {
      const content = fs.readFileSync(EMAIL_LOG_PATH, "utf8");
      const blocks = content.split("================ [DEV EMAIL CONSOLE] ================");
      for (let i = blocks.length - 1; i >= 0; i--) {
        const block = blocks[i]!;
        if (block.includes(`To: ${recipientEmail}`)) {
          const match = block.match(/\b(\d{6})\b/);
          if (match?.[1]) {
            return match[1];
          }
        }
      }
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for OTP email to ${recipientEmail}`);
}

test.describe("Phase 1 End-to-End Customer & Demo Electrician Journey", () => {
  test("completes the full demo script from new visitor to review across two browser contexts, checks 360px/768px/1280px layout, and verifies API error recovery", async ({
    browser,
  }) => {
    const customerEmail = `e2e.customer.${Date.now()}@example.com`;
    const reviewText = "সমস্যা দ্রুত ঠিক করে দিয়েছেন, ব্যবহার খুব ভালো।";

    // Context 1: Customer on a 360px mobile phone with Dhaka GPS granted
    const customerContext = await browser.newContext({
      viewport: { width: 360, height: 800 },
      geolocation: { latitude: 23.7461, longitude: 90.3742 },
      permissions: ["geolocation"],
    });
    const customerPage = await customerContext.newPage();

    // Context 2: Sample Electrician in a separate browser context (/demo)
    const demoContext = await browser.newContext({
      viewport: { width: 1024, height: 800 },
    });
    const demoPage = await demoContext.newPage();

    try {
      // 0. Open Help page and verify responsive layout at 360px, 768px, 1280px
      await customerPage.goto("/help");
      await expect(
        customerPage.getByRole("heading", { name: "সাহায্য, দাম ও নিরাপত্তা" })
      ).toBeVisible();
      await assertNoHorizontalOverflow(customerPage, "/help @ 360px");

      await customerPage.setViewportSize({ width: 768, height: 900 });
      await assertNoHorizontalOverflow(customerPage, "/help @ 768px");

      await customerPage.setViewportSize({ width: 1280, height: 900 });
      await assertNoHorizontalOverflow(customerPage, "/help @ 1280px");

      // Back to 360px mobile-first viewport for the entire customer journey
      await customerPage.setViewportSize({ width: 360, height: 800 });

      // 0b. Verify error & retry recovery when API is temporarily failing on Home
      let failCatalogOnce = true;
      await customerPage.route("**/api/catalog", async (route) => {
        if (failCatalogOnce) {
          failCatalogOnce = false;
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: JSON.stringify({ error: "সার্ভার সাময়িকভাবে বন্ধ আছে।" }),
          });
          return;
        }
        await route.continue();
      });

      await customerPage.goto("/");
      await expect(customerPage.getByRole("button", { name: "আবার চেষ্টা করুন" })).toBeVisible();
      await customerPage.getByRole("button", { name: "আবার চেষ্টা করুন" }).click();
      await expect(customerPage.getByRole("link", { name: /ফ্যানের সমস্যা/ })).toBeVisible();
      await assertNoHorizontalOverflow(customerPage, "/ @ 360px");

      // 1. Open /demo in separate browser context & sign in as Rahim Uddin
      await demoPage.goto("/demo");
      await demoPage.getByLabel("ইমেইল ঠিকানা").fill(SAMPLE_ELECTRICIAN_EMAIL);
      await demoPage.getByLabel("পাসওয়ার্ড").fill(SAMPLE_ELECTRICIAN_PASSWORD);
      await demoPage.getByRole("button", { name: "লগ ইন" }).click();
      await expect(demoPage.getByText("ডেমো ইলেকট্রিশিয়ান প্যানেল — রহিম উদ্দিন")).toBeVisible();

      // 2. Customer taps "ফ্যানের সমস্যা" icon on Home -> Problem page pre-selected
      await customerPage.getByRole("link", { name: /ফ্যানের সমস্যা/ }).click();
      await expect(customerPage).toHaveURL(/\/request\/problem/);
      await assertNoHorizontalOverflow(customerPage, "/request/problem @ 360px");

      await customerPage
        .getByLabel(/সমস্যার বিবরণ/)
        .fill("বসার ঘরের সিলিং ফ্যান ঘুরছে না");
      await customerPage.getByRole("button", { name: "ঠিকানা দিন" }).click();

      // Location step: tap "আমার লোকেশন যোগ করুন", confirm GPS pin & auto-populated details, then type exact area & address
      await expect(customerPage).toHaveURL(/\/request\/location/);
      await customerPage.getByRole("button", { name: "আমার লোকেশন যোগ করুন" }).click();
      await expect(customerPage.getByText(/মানচিত্রে পিন যোগ করা হয়েছে/)).toBeVisible();
      await expect(customerPage.getByLabel(/এলাকা/)).not.toHaveValue("");
      await expect(customerPage.getByLabel(/ঠিকানা/)).not.toHaveValue("");

      await customerPage.getByLabel(/এলাকা/).fill("ধানমন্ডি");
      await customerPage.getByLabel(/ঠিকানা/).fill("বাড়ি ১২, রোড ৫, ধানমন্ডি");
      await customerPage.getByLabel(/পরিচিত স্থান/).fill("সাতমসজিদ রোডের পাশে");
      await assertNoHorizontalOverflow(customerPage, "/request/location @ 360px");
      await customerPage.getByRole("button", { name: "ইলেকট্রিশিয়ান দেখুন" }).click();

      // Electrician list step: see Rahim Uddin with Verified & Sample badges -> request
      await expect(customerPage).toHaveURL(/\/request\/electrician/);
      await expect(customerPage.getByText("রহিম উদ্দিন")).toBeVisible();
      await expect(customerPage.getByText("নমুনা তথ্য")).toBeVisible();
      await assertNoHorizontalOverflow(customerPage, "/request/electrician @ 360px");
      await customerPage
        .getByRole("button", { name: "এই ইলেকট্রিশিয়ানকে ডাকুন" })
        .click();

      // Confirm step -> register new account on the way -> verify email -> return with all data kept!
      await expect(customerPage).toHaveURL(/\/request\/confirm/);
      await assertNoHorizontalOverflow(customerPage, "/request/confirm @ 360px");
      await customerPage
        .getByRole("link", { name: "নতুন অ্যাকাউন্ট খুলে অনুরোধ পাঠান" })
        .click();

      await expect(customerPage).toHaveURL(/\/register/);
      await customerPage.getByLabel("আপনার নাম").fill("তানভীর হোসেন");
      await customerPage.getByLabel("ইমেইল ঠিকানা").fill(customerEmail);
      await customerPage.getByLabel("মোবাইল নম্বর").fill("০১৭১২৩৪৫৬৭৮");
      await customerPage.getByLabel("পাসওয়ার্ড").fill("CustomerPass123!");
      await customerPage.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();

      await expect(customerPage).toHaveURL(/\/verify-email/);
      const otpCode = await waitForLatestEmailOtp(customerEmail);
      await customerPage.getByLabel("৬ সংখ্যার কোড").fill(otpCode);
      await customerPage.getByRole("button", { name: "ইমেইল যাচাই করুন" }).click();

      // Automatically returned to /request/confirm with all entered data preserved!
      await expect(customerPage).toHaveURL(/\/request\/confirm/);
      await expect(customerPage.getByText("বাড়ি ১২, রোড ৫, ধানমন্ডি")).toBeVisible();
      await expect(customerPage.getByText("01712345678")).toBeVisible();

      // Send request!
      await customerPage.getByRole("button", { name: "অনুরোধ পাঠান" }).click();
      await expect(customerPage).toHaveURL(/\/jobs\/[0-9a-f-]+$/);
      await expect(
        customerPage.getByText("পেজটি খোলা রাখুন। ইলেকট্রিশিয়ান সাড়া দিলে এখানেই জানতে পারবেন।")
      ).toBeVisible();

      // 3. Electrician accepts LIVE on /demo -> Customer screen changes by itself (NO refresh!)
      await expect(demoPage.getByText("ধানমন্ডি")).toBeVisible();
      await expect(demoPage.getByText("বাড়ি ১২, রোড ৫, ধানমন্ডি")).toHaveCount(0);
      await demoPage.getByRole("button", { name: "গ্রহণ করুন" }).click();

      const startCodeLocator = customerPage.getByTestId("start-code-display");
      await expect(startCodeLocator).toBeVisible();
      const startCode = (await startCodeLocator.textContent())!.trim();
      expect(startCode).toMatch(/^\d{4}$/);
      await assertNoHorizontalOverflow(customerPage, "/jobs/:id accepted @ 360px");

      // Verify start code NEVER appears on /demo page
      const demoAcceptedText = await demoPage.locator("body").innerText();
      expect(demoAcceptedText).not.toContain(startCode);

      // 4. Electrician enters start code -> sends 500 + 300 quote -> Customer approves LIVE!
      await demoPage.getByLabel("শুরুর কোড দিন").fill(startCode);
      await demoPage.getByRole("button", { name: /পৌঁছেছি/ }).click();

      await expect(
        customerPage.getByText("ইলেকট্রিশিয়ান সমস্যা পরীক্ষা করছেন")
      ).toBeVisible();

      await demoPage.getByLabel("মজুরি").fill("500");
      await demoPage.getByLabel("মালামাল").fill("300");
      await demoPage
        .getByLabel("ইলেকট্রিশিয়ানের নোট")
        .fill("নতুন ক্যাপাসিটর ও সার্ভিসিং");
      await demoPage.getByRole("button", { name: "দাম পাঠান" }).click();

      await expect(
        customerPage.getByText("ইলেকট্রিশিয়ান দাম পাঠিয়েছেন")
      ).toBeVisible();
      await expect(
        customerPage.getByText("৳৮০০", { exact: true })
      ).toBeVisible();
      await customerPage.getByRole("button", { name: "দাম অনুমোদন করুন" }).click();

      const finishCodeLocator = customerPage.getByTestId("finish-code-display");
      await expect(finishCodeLocator).toBeVisible();
      const finishCode = (await finishCodeLocator.textContent())!.trim();
      expect(finishCode).toMatch(/^\d{4}$/);

      // 5. Electrician enters finish code -> Customer sees ৳৮০০ payment screen LIVE -> Electrician confirms payment -> Customer reviews!
      await demoPage.getByLabel("শেষের কোড দিন").fill(finishCode);
      await demoPage.getByRole("button", { name: /কাজ শেষ করুন/ }).click();

      await expect(customerPage.getByTestId("payment-bill-total")).toHaveText("৳৮০০");
      await expect(
        customerPage.getByText("এটি ডেমো। এখানে আসল টাকা লেনদেন হয় না।")
      ).toBeVisible();
      await customerPage.getByRole("button", { name: "বিকাশ" }).click();
      await expect(customerPage.getByText("01XXXXXXXXX")).toBeVisible();
      await assertNoHorizontalOverflow(customerPage, "/jobs/:id payment @ 360px");

      await demoPage.getByRole("button", { name: "বিকাশ" }).click();
      await demoPage.getByRole("button", { name: "পেমেন্ট পেয়েছি" }).click();

      // Customer sees Receipt (৳৮০০) LIVE and submits 5-star review
      await expect(customerPage.getByTestId("receipt-amount")).toHaveText("৳৮০০");
      await customerPage.getByRole("button", { name: "৫ স্টার" }).click();
      await customerPage.getByRole("button", { name: "সময়মতো এসেছেন" }).click();
      await customerPage.getByRole("button", { name: "ন্যায্য দাম" }).click();
      await customerPage.getByLabel(/মন্তব্য/).fill(reviewText);
      await customerPage.getByRole("button", { name: "রেটিং দিন" }).click();

      await expect(
        customerPage.getByText("আপনার রিভিউ সংরক্ষিত হয়েছে")
      ).toBeVisible();

      // 6. Verify job appears in Job History (/jobs) and review appears on Electrician Profile!
      await customerPage.goto("/jobs");
      await expect(customerPage.getByText("ফ্যানের সমস্যা")).toBeVisible();
      await expect(customerPage.getByText("৳৮০০", { exact: true })).toBeVisible();
      await expect(customerPage.getByText("কাজ সম্পন্ন", { exact: true })).toBeVisible();
      await assertNoHorizontalOverflow(customerPage, "/jobs @ 360px");

      await customerPage.goto("/electricians/sample-electrician-rahim-uddin");
      await expect(customerPage.getByText(reviewText)).toBeVisible();
      await assertNoHorizontalOverflow(
        customerPage,
        "/electricians/sample-electrician-rahim-uddin @ 360px"
      );
    } finally {
      await customerContext.close();
      await demoContext.close();
    }
  });
});
