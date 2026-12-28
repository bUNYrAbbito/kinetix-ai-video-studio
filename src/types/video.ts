export type GenerationMode = "t2v" | "i2v";

export type AspectRatio = "16:9" | "9:16";

export type Resolution = "720p" | "1080p";

export type DurationSeconds = 4 | 6 | 8;

export type JobStatus = "processing" | "completed" | "failed";

export type StylePresetId =
  | "none"
  | "cinematic"
  | "photorealistic"
  | "anime"
  | "cyberpunk"
  | "3d-render"
  | "documentary"
  | "vintage-35mm";

export type CameraMotionId =
  | "auto"
  | "slow-dolly-in"
  | "aerial-drone"
  | "orbit"
  | "tracking-shot"
  | "handheld"
  | "static-tripod"
  | "timelapse";

export type VideoApiKind = "veo" | "omni";

export interface ModelOption {
  id: string;
  label: string;
  shortLabel: string;
  apiKind: VideoApiKind;
  badge: string;
  description: string;
}

export interface StylePreset {
  id: StylePresetId;
  label: string;
  promptSuffix: string;
  accentFrom: string;
  accentTo: string;
  palette: [string, string, string];
}

export interface CameraMotionPreset {
  id: CameraMotionId;
  label: string;
  promptHint: string;
}

/** Public customer-safe job object (no API, model, or internal IDs). */
export interface VideoJob {
  id: string;
  prompt: string;
  originalPrompt?: string;
  negativePrompt?: string;
  generationMode: GenerationMode;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  durationSeconds: DurationSeconds;
  style: StylePresetId;
  cameraMotion: CameraMotionId;
  status: JobStatus;
  progress: number;
  statusMessage?: string;
  videoUrl?: string;
  mimeType?: string;
  thumbnailUrl?: string;
  sourceImageName?: string;
  error?: string;
  createdAt: string;
  completedAt?: string;
}

/** Internal server-only job record persisted in .data/history.json. */
export interface ServerVideoJob extends VideoJob {
  engineMode: "live" | "local";
  model: string;
  apiKind: VideoApiKind;
  operationName?: string;
  interactionId?: string;
}

export interface EnhancePromptResponse {
  enhancedPrompt: string;
  negativePrompt: string;
  suggestedStyle: StylePresetId;
  suggestedCamera: CameraMotionId;
}

export interface UploadedImagePayload {
  base64: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  fileName: string;
  dataUrl: string;
  width?: number;
  height?: number;
}
