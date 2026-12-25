const EN_TO_BN_DIGITS: Record<string, string> = {
  "0": "০",
  "1": "১",
  "2": "২",
  "3": "৩",
  "4": "৪",
  "5": "৫",
  "6": "৬",
  "7": "৭",
  "8": "৮",
  "9": "৯",
};

const BN_TO_EN_DIGITS: Record<string, string> = {
  "০": "0",
  "১": "1",
  "২": "2",
  "৩": "3",
  "৪": "4",
  "৫": "5",
  "৬": "6",
  "৭": "7",
  "৮": "8",
  "৯": "9",
};

const BN_MONTHS = [
  "জানুয়ারি",
  "ফেব্রুয়ারি",
  "মার্চ",
  "এপ্রিল",
  "মে",
  "জুন",
  "জুলাই",
  "আগস্ট",
  "সেপ্টেম্বর",
  "অক্টোবর",
  "নভেম্বর",
  "ডিসেম্বর",
] as const;

export function toBanglaDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => EN_TO_BN_DIGITS[d] ?? d);
}

export function toEnglishDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] ?? d);
}

export function normalizeNumericInput(value: string): string {
  return toEnglishDigits(value).trim();
}

export function formatTaka(amount: number): string {
  const whole = Math.round(amount);
  const formatted = whole.toLocaleString("en-US");
  return `৳${toBanglaDigits(formatted)}`;
}

export function formatRating(rating: number): string {
  return toBanglaDigits(rating.toFixed(1));
}

function getDhakaParts(input: string | Date): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
} {
  const date = typeof input === "string" ? new Date(input) : input;
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour") % 24,
    minute: read("minute"),
  };
}

export function formatBangladeshDate(input: string | Date): string {
  const { year, month, day } = getDhakaParts(input);
  const monthName = BN_MONTHS[month - 1] ?? "";
  return `${toBanglaDigits(day)} ${monthName} ${toBanglaDigits(year)}`;
}

export function formatBangladeshTime(input: string | Date): string {
  const { hour, minute } = getDhakaParts(input);
  let period = "রাত";
  if (hour >= 5 && hour < 12) period = "সকাল";
  else if (hour >= 12 && hour < 15) period = "দুপুর";
  else if (hour >= 15 && hour < 18) period = "বিকাল";
  else if (hour >= 18 && hour < 20) period = "সন্ধ্যা";

  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const minPadded = String(minute).padStart(2, "0");
  return `${period} ${toBanglaDigits(hour12)}:${toBanglaDigits(minPadded)}`;
}

export function formatBangladeshDateTime(input: string | Date): string {
  return `${formatBangladeshDate(input)}, ${formatBangladeshTime(input)}`;
}
