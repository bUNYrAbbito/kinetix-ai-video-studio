import { createHash } from "node:crypto";
import { GenerateVideosOperation, GoogleGenAI } from "@google/genai";
import fs from "node:fs/promises";
import { DEFAULT_NEGATIVE_PROMPT } from "@/lib/presets";
import { inferCameraFromPrompt, inferStyleFromPrompt } from "@/lib/prompts";
import { ensureDataDirs, resolveVideoPath, saveVideoBuffer } from "@/lib/history-store";
import type {
  AspectRatio,
  CameraMotionId,
  DurationSeconds,
  EnhancePromptResponse,
  GenerationMode,
  Resolution,
  StylePresetId,
  VideoApiKind,
} from "@/types/video";

export function getApiKey(): string | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : undefined;
}

export function getDefaultTextModel(): string {
  return process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export function getDefaultVideoModel(): string {
  return process.env.GEMINI_VIDEO_MODEL?.trim() || "gemini-omni-1.2-flash";
}

let videoFallbackState: { keyHash: string; blockedUntil: number } | null = null;
const TIER_COOLDOWN_MS = 10 * 60 * 1000;

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function isQuotaOrTierError(err: unknown): boolean {
  const raw =
    err instanceof Error ? err.message : typeof err === "string" ? err : String(err);
  const status =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: unknown }).statusCode)
      : undefined;
  return (
    status === 429 ||
    status === 403 ||
    /limit:\s*0|free tier|too_many_requests|resource_exhausted|quota|billing|rate limit|not supported/i.test(
      raw
    )
  );
}

export function isExplicitTierUnavailable(err: unknown): boolean {
  const raw =
    err instanceof Error ? err.message : typeof err === "string" ? err : String(err);
  return /limit:\s*0|free tier|billing|paid tier|upgrade your tier/i.test(raw);
}

export function isVideoTierTemporarilyUnavailable(): boolean {
  const key = getApiKey();
  if (!key || !videoFallbackState) return false;
  if (videoFallbackState.keyHash !== hashKey(key)) return false;
  return Date.now() < videoFallbackState.blockedUntil;
}

export function markVideoTierUnavailable(): void {
  const key = getApiKey();
  if (!key) return;
  videoFallbackState = {
    keyHash: hashKey(key),
    blockedUntil: Date.now() + TIER_COOLDOWN_MS,
  };
}

export function isLiveApiEnabled(): boolean {
  return Boolean(getApiKey());
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("Video engine key is not configured.");
  }
  return new GoogleGenAI({ apiKey });
}

/** Logs diagnostics server-side and returns a neutral customer-safe error message. */
export function formatPublicError(err: unknown): string {
  console.error("[video-studio]", err);
  const raw =
    err instanceof Error ? err.message : typeof err === "string" ? err : "";

  if (/429|quota|resource_exhausted|rate limit/i.test(raw)) {
    return "High demand right now. Please wait a moment and try again.";
  }
  if (/safety|filter|blocked|policy/i.test(raw)) {
    return "This prompt could not be processed. Please adjust your description and try again.";
  }
  return "We couldn't complete this video right now. Please try again in a moment.";
}

export async function enhancePromptWithGemini(params: {
  prompt: string;
  style: StylePresetId;
  cameraMotion: CameraMotionId;
  generationMode: GenerationMode;
  aspectRatio: AspectRatio;
  hasReferenceImage: boolean;
}): Promise<EnhancePromptResponse> {
  const ai = getGenAIClient();
  const model = getDefaultTextModel();

  const systemInstruction = [
    "You are an expert cinematography director and video prompt writer.",
    "Rewrite the user's raw video idea (which may be in English, Hindi, or Hinglish) into a crisp, vivid, English prompt for cinematic video generation.",
    "Focus on concrete visual subject action, camera movement, lens/framing, lighting, environment atmosphere, textures, and subtle ambient audio cues.",
    "Avoid buzzword spam or meta phrases like 'create a video of'. Keep enhancedPrompt under 90 words.",
    "Return strictly valid JSON with keys: enhancedPrompt (string), negativePrompt (string), suggestedStyle (one of: none, cinematic, photorealistic, anime, cyberpunk, 3d-render, documentary, vintage-35mm), suggestedCamera (one of: auto, slow-dolly-in, aerial-drone, orbit, tracking-shot, handheld, static-tripod, timelapse).",
  ].join(" ");

  const userPayload = [
    `Mode: ${params.generationMode === "i2v" ? "Image-to-Video" : "Text-to-Video"}`,
    `Aspect Ratio: ${params.aspectRatio}`,
    `Preferred Style: ${params.style}`,
    `Preferred Camera: ${params.cameraMotion}`,
    `Has Reference Image: ${params.hasReferenceImage ? "yes" : "no"}`,
    `Idea: ${params.prompt}`,
  ].join("\n");

  const response = await ai.interactions.create(
    {
      model,
      system_instruction: systemInstruction,
      input: userPayload,
      response_format: {
        type: "text",
        mime_type: "application/json",
      },
      generation_config: {
        temperature: 0.7,
      },
    },
    {
      timeout_ms: 18_000,
      retries: { strategy: "none" },
    }
  );

  const text = response.output_text?.trim();
  if (!text) {
    throw new Error("Empty prompt improvement response.");
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    const clean = text.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
    parsed = JSON.parse(clean) as Record<string, unknown>;
  }

  const allowedStyles = new Set<StylePresetId>([
    "none",
    "cinematic",
    "photorealistic",
    "anime",
    "cyberpunk",
    "3d-render",
    "documentary",
    "vintage-35mm",
  ]);
  const allowedCameras = new Set<CameraMotionId>([
    "auto",
    "slow-dolly-in",
    "aerial-drone",
    "orbit",
    "tracking-shot",
    "handheld",
    "static-tripod",
    "timelapse",
  ]);

  const rawStyle = String(parsed.suggestedStyle ?? "") as StylePresetId;
  const rawCamera = String(parsed.suggestedCamera ?? "") as CameraMotionId;

  return {
    enhancedPrompt:
      typeof parsed.enhancedPrompt === "string" && parsed.enhancedPrompt.trim()
        ? parsed.enhancedPrompt.trim()
        : params.prompt,
    negativePrompt:
      typeof parsed.negativePrompt === "string" && parsed.negativePrompt.trim()
        ? parsed.negativePrompt.trim()
        : DEFAULT_NEGATIVE_PROMPT,
    suggestedStyle: allowedStyles.has(rawStyle)
      ? rawStyle
      : inferStyleFromPrompt(params.prompt),
    suggestedCamera: allowedCameras.has(rawCamera)
      ? rawCamera
      : inferCameraFromPrompt(params.prompt),
  };
}

export interface StartLiveVideoParams {
  model: string;
  apiKind: VideoApiKind;
  prompt: string;
  negativePrompt?: string;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  durationSeconds: DurationSeconds;
  image?: {
    base64: string;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
  };
}

export interface StartLiveVideoResult {
  operationName?: string;
  interactionId?: string;
  immediateVideoBuffer?: Buffer;
  status: "processing" | "completed";
}

export async function startLiveVideoGeneration(
  params: StartLiveVideoParams
): Promise<StartLiveVideoResult> {
  const ai = getGenAIClient();

  if (params.apiKind === "omni") {
    const promptText = params.image
      ? `Use this image as the starting frame. ${params.prompt}`
      : params.prompt;
    const finalText = params.negativePrompt
      ? `${promptText}\n\nAvoid: ${params.negativePrompt}`
      : promptText;

    const input = params.image
      ? [
          {
            type: "image" as const,
            data: params.image.base64,
            mime_type: params.image.mimeType,
          },
          {
            type: "text" as const,
            text: finalText,
          },
        ]
      : finalText;

    const interaction = await ai.interactions.create(
      {
        model: params.model,
        input,
        background: true,
        store: true,
        response_format: {
          type: "video",
          aspect_ratio: params.aspectRatio,
          resolution: params.resolution,
          duration: `${params.durationSeconds}s`,
          delivery: "uri",
        },
      },
      {
        timeout_ms: 20_000,
        retries: { strategy: "none" },
      }
    );

    if (interaction.status === "completed") {
      const extracted = await extractVideoFromInteraction(ai, interaction);
      if (extracted.buffer) {
        return {
          interactionId: interaction.id,
          immediateVideoBuffer: extracted.buffer,
          status: "completed",
        };
      }
    }

    return {
      interactionId: interaction.id,
      status: "processing",
    };
  }

  const operation = await ai.models.generateVideos({
    model: params.model,
    prompt: params.prompt,
    ...(params.image
      ? {
          image: {
            imageBytes: params.image.base64,
            mimeType: params.image.mimeType,
          },
        }
      : {}),
    config: {
      aspectRatio: params.aspectRatio,
      resolution: params.resolution,
      durationSeconds: params.durationSeconds,
      numberOfVideos: 1,
      ...(params.negativePrompt ? { negativePrompt: params.negativePrompt } : {}),
    },
  });

  if (!operation.name) {
    throw new Error("Missing generation operation handle.");
  }

  return {
    operationName: operation.name,
    status: "processing",
  };
}

async function fetchGoogleVideoUri(uri: string): Promise<Buffer> {
  const apiKey = getApiKey();
  const headers: HeadersInit = apiKey ? { "x-goog-api-key": apiKey } : {};
  const res = await fetch(uri, { headers });
  if (!res.ok) {
    throw new Error(`Video download failed (HTTP ${res.status}).`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function extractVideoFromInteraction(
  ai: GoogleGenAI,
  interaction: {
    output_video?: { data?: string; uri?: string };
    steps?: Array<unknown>;
  }
): Promise<{ buffer: Buffer | null; pendingFileId?: string }> {
  const resolveFromBlock = async (block: {
    data?: string;
    uri?: string;
  }): Promise<{ buffer: Buffer | null; pendingFileId?: string }> => {
    if (block.data) {
      return { buffer: Buffer.from(block.data, "base64") };
    }
    if (block.uri) {
      const fileMatch = block.uri.match(/files\/([a-zA-Z0-9_-]+)/);
      if (fileMatch?.[1]) {
        const fileName = `files/${fileMatch[1]}`;
        try {
          const fInfo = await ai.files.get({ name: fileName });
          if (fInfo.state === "FAILED") {
            throw new Error("Video processing failed.");
          }
          if (fInfo.state !== "ACTIVE") {
            return { buffer: null, pendingFileId: fileMatch[1] };
          }
        } catch (err) {
          if (err instanceof Error && /failed/i.test(err.message)) throw err;
          return { buffer: null, pendingFileId: fileMatch[1] };
        }
      }
      return { buffer: await fetchGoogleVideoUri(block.uri) };
    }
    return { buffer: null };
  };

  if (interaction.output_video) {
    return await resolveFromBlock(interaction.output_video);
  }
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (typeof step !== "object" || step === null || !("content" in step)) {
        continue;
      }
      const content = (step as { content?: unknown }).content;
      if (!Array.isArray(content)) continue;
      for (const block of content) {
        if (typeof block !== "object" || block === null) continue;
        const candidate = block as {
          type?: string;
          data?: string;
          uri?: string;
        };
        if (candidate.type === "video") {
          return await resolveFromBlock(candidate);
        }
      }
    }
  }
  return { buffer: null };
}

export interface PollJobResult {
  status: "processing" | "completed" | "failed";
  progress: number;
  statusMessage: string;
  savedVideoPath?: string;
  error?: string;
}

export async function pollLiveVideoJob(params: {
  jobId: string;
  apiKind: VideoApiKind;
  operationName?: string;
  interactionId?: string;
  elapsedSec: number;
}): Promise<PollJobResult> {
  const ai = getGenAIClient();

  if (params.apiKind === "omni" && params.interactionId) {
    const interaction = await ai.interactions.get(params.interactionId);

    if (interaction.status === "failed" || interaction.status === "cancelled") {
      console.error("[video-studio] omni failed:", interaction.errors);
      return {
        status: "failed",
        progress: 0,
        statusMessage: "Could not finish video.",
        error: "We couldn't create this video right now. Please try again.",
      };
    }

    if (interaction.status === "completed") {
      const extracted = await extractVideoFromInteraction(ai, interaction);
      if (extracted.pendingFileId) {
        return {
          status: "processing",
          progress: 90,
          statusMessage: "Finishing your video…",
        };
      }
      if (!extracted.buffer || extracted.buffer.length === 0) {
        return {
          status: "failed",
          progress: 0,
          statusMessage: "Could not finish video.",
          error: "No video was returned. Please try adjusting your prompt.",
        };
      }
      const savedVideoPath = await saveVideoBuffer(params.jobId, extracted.buffer);
      return {
        status: "completed",
        progress: 100,
        statusMessage: "Video ready.",
        savedVideoPath,
      };
    }

    const estimated = Math.min(92, Math.max(20, Math.round(18 + params.elapsedSec * 1.4)));
    return {
      status: "processing",
      progress: estimated,
      statusMessage:
        params.elapsedSec < 20
          ? "Preparing your scene…"
          : "Generating smooth motion and sound…",
    };
  }

  if (!params.operationName) {
    return {
      status: "failed",
      progress: 0,
      statusMessage: "Could not finish video.",
      error: "We couldn't resume this video. Please try creating it again.",
    };
  }

  const stub = new GenerateVideosOperation();
  stub.name = params.operationName;
  const op = await ai.operations.getVideosOperation({ operation: stub });

  if (!op.done) {
    const estimated = Math.min(92, Math.max(18, Math.round(16 + params.elapsedSec * 1.2)));
    return {
      status: "processing",
      progress: estimated,
      statusMessage:
        params.elapsedSec < 20
          ? "Preparing your scene…"
          : params.elapsedSec < 50
            ? "Creating your video frames…"
            : "Finishing final details…",
    };
  }

  if (op.error) {
    return {
      status: "failed",
      progress: 0,
      statusMessage: "Could not finish video.",
      error: formatPublicError(op.error),
    };
  }

  const raiCount = op.response?.raiMediaFilteredCount ?? 0;
  const generatedVideo = op.response?.generatedVideos?.[0];
  if (!generatedVideo?.video) {
    console.error(
      "[video-studio] no video returned:",
      raiCount,
      op.response?.raiMediaFilteredReasons
    );
    return {
      status: "failed",
      progress: 0,
      statusMessage: "Could not finish video.",
      error:
        raiCount > 0
          ? "This prompt could not be processed. Please adjust your description and try again."
          : "We couldn't create this video right now. Please try again.",
    };
  }

  await ensureDataDirs();
  const targetPath = resolveVideoPath(params.jobId);

  if (generatedVideo.video.videoBytes) {
    const buffer = Buffer.from(generatedVideo.video.videoBytes, "base64");
    await saveVideoBuffer(params.jobId, buffer);
  } else {
    try {
      await ai.files.download({
        file: generatedVideo.video,
        downloadPath: targetPath,
      });
    } catch (downloadErr) {
      if (generatedVideo.video.uri) {
        const buffer = await fetchGoogleVideoUri(generatedVideo.video.uri);
        await saveVideoBuffer(params.jobId, buffer);
      } else {
        throw downloadErr;
      }
    }
  }

  const stat = await fs.stat(targetPath);
  if (stat.size === 0) {
    return {
      status: "failed",
      progress: 0,
      statusMessage: "Could not finish video.",
      error: "We couldn't save this video. Please try again.",
    };
  }

  return {
    status: "completed",
    progress: 100,
    statusMessage: "Video ready.",
    savedVideoPath: targetPath,
  };
}
