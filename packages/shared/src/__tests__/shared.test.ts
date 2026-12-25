import { describe, expect, it } from "vitest";
import {
  bdPhoneSchema,
  canTransitionJobState,
  digitsCodeSchema,
  formatBangladeshDate,
  formatTaka,
  quoteInputSchema,
  toBanglaDigits,
  toEnglishDigits,
} from "../index.js";

describe("@mistribhai/shared", () => {
  it("converts digits between English and Bangla", () => {
    expect(toBanglaDigits(800)).toBe("৮০০");
    expect(toBanglaDigits("150")).toBe("১৫০");
    expect(toEnglishDigits("০১৭১২৩৪৫৬৭৮")).toBe("01712345678");
  });

  it("formats whole taka in Bangla digits", () => {
    expect(formatTaka(800)).toBe("৳৮০০");
    expect(formatTaka(150)).toBe("৳১৫০");
    expect(formatTaka(3000)).toBe("৳৩,০০০");
  });

  it("formats Bangladesh dates in Bangla", () => {
    // 2026-01-15T19:00:00Z is 2026-01-16 01:00 in Asia/Dhaka (+06:00)
    expect(formatBangladeshDate("2026-01-15T19:00:00Z")).toBe("১৬ জানুয়ারি ২০২৬");
  });

  it("validates Bangladeshi phone numbers in English and Bangla digits", () => {
    expect(bdPhoneSchema.parse("01712345678")).toBe("01712345678");
    expect(bdPhoneSchema.parse("০১৮১২৩৪৫৬৭৮")).toBe("01812345678");
    expect(() => bdPhoneSchema.parse("01212345678")).toThrow();
    expect(() => bdPhoneSchema.parse("0171234567")).toThrow();
  });

  it("validates 4-digit and 6-digit codes accepting Bangla digits", () => {
    expect(digitsCodeSchema(4).parse("৪৮২৯")).toBe("4829");
    expect(digitsCodeSchema(6).parse("482913")).toBe("482913");
    expect(() => digitsCodeSchema(4).parse("123")).toThrow();
  });

  it("validates quote totals and rejects zero total", () => {
    expect(quoteInputSchema.parse({ labourTk: "৫০০", materialsTk: "৩০০" })).toEqual({
      labourTk: 500,
      materialsTk: 300,
      note: "",
    });
    expect(() => quoteInputSchema.parse({ labourTk: 0, materialsTk: 0 })).toThrow();
  });

  it("enforces allowed job state transitions", () => {
    expect(canTransitionJobState("searching", "accepted")).toBe(true);
    expect(canTransitionJobState("searching", "in_progress")).toBe(false);
    expect(canTransitionJobState("arrived", "awaiting_payment")).toBe(true);
    expect(canTransitionJobState("completed", "cancelled")).toBe(false);
  });
});
