import { NextRequest, NextResponse } from "next/server";
import {
  formatPublicError,
  getDefaultVideoModel,
  isExplicitTierUnavailable,
  isLiveApiEnabled,
  isQuotaOrTierError,
  isVideoTierTemporarilyUnavailable,
  markVideoTierUnavailable,
  startLiveVideoGeneration,
} from "@/lib/gemini";
import {
  createJobId,
  saveVideoBuffer,
  toPublicJob,
  upsertServerJob,
} from "@/lib/history-store";
import { resolveModelOption } from "@/lib/presets";
import { composeFinalPrompt } from "@/lib/prompts";
import {
  MAX_IMAGE_BYTES,
  estimateBase64Bytes,
  generateVideoRequestSchema,
} from "@/lib/validation";
import type { ServerVideoJob } from "@/types/video";

export const dynamic = "force-dynamic";

function buildLocalFallbackJob(params: {
  prompt: string;
  originalPrompt?: string;
  negativePrompt?: string;
  generationMode: ServerVideoJob["generationMode"];
  model: string;
  apiKind: ServerVideoJob["apiKind"];
  aspectRatio: ServerVideoJob["aspectRatio"];
  resolution: ServerVideoJob["resolution"];
  durationSeconds: ServerVideoJob["durationSeconds"];
  style: ServerVideoJob["style"];
  cameraMotion: ServerVideoJob["cameraMotion"];
  sourceImageName?: string;
  createdAt: string;
}): ServerVideoJob {
  return {
    id: createJobId("clip"),
    prompt: params.prompt,
    originalPrompt: params.originalPrompt,
    negativePrompt: params.negativePrompt,
    generationMode: params.generationMode,
    engineMode: "local",
    model: params.model,
    apiKind: params.apiKind,
    aspectRatio: params.aspectRatio,
    resolution: params.resolution,
    durationSeconds: params.durationSeconds,
    style: params.style,
    cameraMotion: params.cameraMotion,
    status: "processing",
    progress: 10,
    statusMessage: "Preparing your scene…",
    sourceImageName: params.sourceImageName,
    createdAt: params.createdAt,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = generateVideoRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Please check your video details.",
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (input.generationMode === "i2v" && !input.image) {
      return NextResponse.json(
        { error: "Please upload an image first." },
        { status: 400 }
      );
    }

    if (input.image) {
      const byteSize = estimateBase64Bytes(input.image.base64);
      if (byteSize > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Image is too large (max 8 MB)." },
          { status: 400 }
        );
      }
    }

    const modelOption = resolveModelOption(getDefaultVideoModel());
    const finalPrompt = composeFinalPrompt(
      input.prompt,
      input.style,
      input.cameraMotion
    );
    const createdAt = new Date().toISOString();

    const makeLocalResponse = () => {
      const localJob = buildLocalFallbackJob({
        prompt: input.prompt,
        originalPrompt: input.originalPrompt,
        negativePrompt: input.negativePrompt,
        generationMode: input.generationMode,
        model: modelOption.id,
        apiKind: modelOption.apiKind,
        aspectRatio: input.aspectRatio,
        resolution: input.resolution,
        durationSeconds: input.durationSeconds,
        style: input.style,
        cameraMotion: input.cameraMotion,
        sourceImageName: input.image?.fileName,
        createdAt,
      });
      return NextResponse.json({
        job: toPublicJob(localJob),
        localRender: true,
      });
    };

    if (!isLiveApiEnabled() || isVideoTierTemporarilyUnavailable()) {
      return makeLocalResponse();
    }

    const jobId = createJobId("clip");
    let startResult;
    try {
      startResult = await startLiveVideoGeneration({
        model: modelOption.id,
        apiKind: modelOption.apiKind,
        prompt: finalPrompt,
        negativePrompt: input.negativePrompt,
        aspectRatio: input.aspectRatio,
        resolution: input.resolution,
        durationSeconds: input.durationSeconds,
        image: input.image
          ? {
              base64: input.image.base64,
              mimeType: input.image.mimeType,
            }
          : undefined,
      });
    } catch (err) {
      if (isQuotaOrTierError(err)) {
        if (isExplicitTierUnavailable(err)) {
          markVideoTierUnavailable();
        }
        console.warn(
          "[video-studio] Live video model unavailable on current API tier; using local renderer fallback."
        );
        return makeLocalResponse();
      }
      throw err;
    }

    if (
      startResult.status === "completed" &&
      startResult.immediateVideoBuffer
    ) {
      await saveVideoBuffer(jobId, startResult.immediateVideoBuffer);
      const completedJob: ServerVideoJob = {
        id: jobId,
        prompt: input.prompt,
        originalPrompt: input.originalPrompt,
        negativePrompt: input.negativePrompt,
        generationMode: input.generationMode,
        engineMode: "live",
        model: modelOption.id,
        apiKind: modelOption.apiKind,
        aspectRatio: input.aspectRatio,
        resolution: input.resolution,
        durationSeconds: input.durationSeconds,
        style: input.style,
        cameraMotion: input.cameraMotion,
        status: "completed",
        progress: 100,
        statusMessage: "Video ready.",
        videoUrl: `/api/videos/${jobId}`,
        mimeType: "video/mp4",
        operationName: startResult.operationName,
        interactionId: startResult.interactionId,
        sourceImageName: input.image?.fileName,
        createdAt,
        completedAt: new Date().toISOString(),
      };
      await upsertServerJob(completedJob);
      return NextResponse.json({ job: toPublicJob(completedJob) });
    }

    const job: ServerVideoJob = {
      id: jobId,
      prompt: input.prompt,
      originalPrompt: input.originalPrompt,
      negativePrompt: input.negativePrompt,
      generationMode: input.generationMode,
      engineMode: "live",
      model: modelOption.id,
      apiKind: modelOption.apiKind,
      aspectRatio: input.aspectRatio,
      resolution: input.resolution,
      durationSeconds: input.durationSeconds,
      style: input.style,
      cameraMotion: input.cameraMotion,
      status: "processing",
      progress: 15,
      statusMessage: "Preparing your scene…",
      operationName: startResult.operationName,
      interactionId: startResult.interactionId,
      sourceImageName: input.image?.fileName,
      createdAt,
    };

    await upsertServerJob(job);
    return NextResponse.json({ job: toPublicJob(job) });
  } catch (err) {
    return NextResponse.json(
      { error: formatPublicError(err) },
      { status: 500 }
    );
  }
}
