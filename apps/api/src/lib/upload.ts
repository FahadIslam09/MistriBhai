import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES } from "@mistribhai/shared";
import { env } from "../config/env.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_UPLOADS_DIR = env.UPLOADS_DIR
  ? path.resolve(env.UPLOADS_DIR)
  : path.resolve(__dirname, "../../uploads");

export const photoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

function hasValidImageMagicBytes(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return true;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true;
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }
  return false;
}

export class InvalidImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidImageError";
  }
}

/**
 * Validates real image bytes (JPG/PNG/WebP), re-encodes as WebP without metadata
 * (stripping EXIF/GPS), and stores under private uploads directory.
 */
export async function processAndSaveJobPhoto(
  buffer: Buffer,
  uploadsRootDir = DEFAULT_UPLOADS_DIR
): Promise<string> {
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new InvalidImageError("ছবির আকার সর্বোচ্চ ৫ মেগাবাইট হতে পারে।");
  }

  if (!hasValidImageMagicBytes(buffer)) {
    throw new InvalidImageError("শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।");
  }

  let metadata: sharp.Metadata;
  try {
    metadata = await sharp(buffer).metadata();
  } catch {
    throw new InvalidImageError("ছবিটি বৈধ নয়। অনুগ্রহ করে অন্য ছবি নির্বাচন করুন।");
  }

  if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
    throw new InvalidImageError("শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে।");
  }

  const jobsDir = path.join(uploadsRootDir, "jobs");
  await fs.mkdir(jobsDir, { recursive: true });

  const filename = `${crypto.randomUUID()}.webp`;
  const relativePath = path.join("jobs", filename);
  const fullPath = path.join(uploadsRootDir, relativePath);

  // Re-encode without .withMetadata() to remove EXIF, GPS, and embedded data
  await sharp(buffer)
    .rotate()
    .resize({
      width: 1600,
      height: 1600,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toFile(fullPath);

  return relativePath.replace(/\\/g, "/");
}
