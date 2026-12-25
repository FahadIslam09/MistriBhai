import { z } from "zod";
import {
  BD_PHONE_REGEX,
  PAYMENT_METHODS,
  REVIEW_TAG_KEYS,
} from "./constants.js";
import { normalizeNumericInput } from "./format.js";

export const bdPhoneSchema = z
  .string()
  .transform((val) => normalizeNumericInput(val).replace(/[\s-]/g, ""))
  .refine((val) => BD_PHONE_REGEX.test(val), {
    message: "সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন 017XXXXXXXX)",
  });

export function digitsCodeSchema(length: number) {
  const re = new RegExp(`^\\d{${length}}$`);
  return z
    .string()
    .transform((val) => normalizeNumericInput(val).replace(/\s+/g, ""))
    .refine((val) => re.test(val), {
      message: `${length === 4 ? "৪" : "৬"} সংখ্যার সঠিক কোড লিখুন`,
    });
}

export const takaAmountSchema = z
  .union([z.number(), z.string()])
  .transform((val) => {
    if (typeof val === "number") return val;
    const cleaned = normalizeNumericInput(val).replace(/[,৳\s]/g, "");
    if (cleaned === "") return Number.NaN;
    if (!/^\d+$/.test(cleaned)) return Number.NaN;
    return Number.parseInt(cleaned, 10);
  })
  .refine((val) => Number.isInteger(val) && val >= 0 && val <= 1000000, {
    message: "সঠিক টাকার পরিমাণ লিখুন",
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("সঠিক ইমেইল ঠিকানা লিখুন")
  .max(254, "ইমেইল ঠিকানাটি অনেক বড়");

export const passwordSchema = z
  .string()
  .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে")
  .max(128, "পাসওয়ার্ড সর্বোচ্চ ১২৮ অক্ষরের হতে পারে");

export const personNameSchema = z
  .string()
  .trim()
  .min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে")
  .max(80, "নাম সর্বোচ্চ ৮০ অক্ষরের হতে পারে");

export const quoteInputSchema = z
  .object({
    labourTk: takaAmountSchema,
    materialsTk: takaAmountSchema,
    note: z.string().trim().max(500, "নোট সর্বোচ্চ ৫০০ অক্ষরের হতে পারে").optional().default(""),
    idempotencyKey: z.string().trim().max(100).optional(),
  })
  .refine((data) => data.labourTk + data.materialsTk > 0, {
    message: "মোট দাম ০ টাকার বেশি হতে হবে",
    path: ["labourTk"],
  });

export const paymentConfirmSchema = z.object({
  method: z.enum(PAYMENT_METHODS, {
    errorMap: () => ({ message: "পেমেন্টের মাধ্যম নির্বাচন করুন" }),
  }),
});

export const reviewInputSchema = z.object({
  stars: z
    .union([z.number(), z.string()])
    .transform((v) => (typeof v === "number" ? v : Number.parseInt(normalizeNumericInput(v), 10)))
    .refine((v) => Number.isInteger(v) && v >= 1 && v <= 5, {
      message: "১ থেকে ৫ এর মধ্যে রেটিং দিন",
    }),
  tags: z.array(z.enum(REVIEW_TAG_KEYS)).max(REVIEW_TAG_KEYS.length).optional().default([]),
  comment: z.string().trim().max(500, "মন্তব্য সর্বোচ্চ ৫০০ অক্ষরের হতে পারে").optional().default(""),
});
