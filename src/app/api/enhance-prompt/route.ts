import { NextRequest, NextResponse } from "next/server";
import {
  enhancePromptWithGemini,
  formatPublicError,
  isLiveApiEnabled,
} from "@/lib/gemini";
import { enhancePromptLocally } from "@/lib/prompts";
import { enhancePromptRequestSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = enhancePromptRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Please enter a valid prompt.",
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (!isLiveApiEnabled()) {
      return NextResponse.json(
        enhancePromptLocally({
          prompt: input.prompt,
          style: input.style,
          cameraMotion: input.cameraMotion,
          generationMode: input.generationMode,
        })
      );
    }

    try {
      const result = await enhancePromptWithGemini({
        prompt: input.prompt,
        style: input.style,
        cameraMotion: input.cameraMotion,
        generationMode: input.generationMode,
        aspectRatio: input.aspectRatio,
        hasReferenceImage: input.hasReferenceImage,
      });
      return NextResponse.json(result);
    } catch (err) {
      console.warn(
        "[video-studio] Prompt enhancer fallback activated:",
        err instanceof Error ? err.message : err
      );
      return NextResponse.json(
        enhancePromptLocally({
          prompt: input.prompt,
          style: input.style,
          cameraMotion: input.cameraMotion,
          generationMode: input.generationMode,
        })
      );
    }
  } catch (err) {
    return NextResponse.json(
      { error: formatPublicError(err) },
      { status: 500 }
    );
  }
}
