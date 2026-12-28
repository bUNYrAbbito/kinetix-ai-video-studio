import { z } from "zod";

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

export const generationModeSchema = z.enum(["t2v", "i2v"]);
export const aspectRatioSchema = z.enum(["16:9", "9:16"]);
export const resolutionSchema = z.enum(["720p", "1080p"]);
export const durationSecondsSchema = z.union([
  z.literal(4),
  z.literal(6),
  z.literal(8),
]);

export const stylePresetSchema = z.enum([
  "none",
  "cinematic",
  "photorealistic",
  "anime",
  "cyberpunk",
  "3d-render",
  "documentary",
  "vintage-35mm",
]);

export const cameraMotionSchema = z.enum([
  "auto",
  "slow-dolly-in",
  "aerial-drone",
  "orbit",
  "tracking-shot",
  "handheld",
  "static-tripod",
  "timelapse",
]);

export const imageMimeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export const enhancePromptRequestSchema = z.object({
  prompt: z.string().trim().min(3, "Please enter a short idea first.").max(1500),
  style: stylePresetSchema.default("none"),
  cameraMotion: cameraMotionSchema.default("auto"),
  generationMode: generationModeSchema.default("t2v"),
  aspectRatio: aspectRatioSchema.default("16:9"),
  hasReferenceImage: z.boolean().default(false),
});

export const generateVideoRequestSchema = z.object({
  prompt: z.string().trim().min(3, "Please describe the video you want to create.").max(2000),
  originalPrompt: z.string().trim().max(2000).optional(),
  negativePrompt: z.string().trim().max(1000).optional(),
  generationMode: generationModeSchema.default("t2v"),
  aspectRatio: aspectRatioSchema.default("16:9"),
  resolution: resolutionSchema.default("720p"),
  durationSeconds: durationSecondsSchema.default(6),
  style: stylePresetSchema.default("cinematic"),
  cameraMotion: cameraMotionSchema.default("auto"),
  image: z
    .object({
      base64: z.string().min(16).max(16_000_000),
      mimeType: imageMimeSchema,
      fileName: z.string().trim().max(200).default("photo.png"),
    })
    .optional(),
});

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

export function estimateBase64Bytes(base64: string): number {
  const clean = base64.replace(/\s+/g, "");
  const padding = clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export function isSafeJobId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return cleaned || "kinetix-video";
}
