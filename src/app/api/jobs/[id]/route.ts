import { NextRequest, NextResponse } from "next/server";
import { formatPublicError, pollLiveVideoJob } from "@/lib/gemini";
import {
  deleteServerJob,
  getServerJob,
  toPublicJob,
  updateServerJob,
} from "@/lib/history-store";
import { isSafeJobId } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isSafeJobId(id)) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const job = await getServerJob(id);
    if (!job) {
      return NextResponse.json({ error: "Video not found." }, { status: 404 });
    }

    if (job.engineMode !== "live" || job.status !== "processing") {
      return NextResponse.json({ job: toPublicJob(job) });
    }

    const elapsedSec = Math.max(
      0,
      Math.floor((Date.now() - new Date(job.createdAt).getTime()) / 1000)
    );

    const poll = await pollLiveVideoJob({
      jobId: job.id,
      apiKind: job.apiKind,
      operationName: job.operationName,
      interactionId: job.interactionId,
      elapsedSec,
    });

    const updated = await updateServerJob(job.id, (existing) => ({
      ...existing,
      status: poll.status,
      progress: poll.progress,
      statusMessage: poll.statusMessage,
      error: poll.error,
      ...(poll.status === "completed"
        ? {
            videoUrl: `/api/videos/${existing.id}`,
            mimeType: "video/mp4",
            completedAt: new Date().toISOString(),
          }
        : {}),
    }));

    return NextResponse.json({ job: toPublicJob(updated ?? job) });
  } catch (err) {
    return NextResponse.json(
      { error: formatPublicError(err) },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!isSafeJobId(id)) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const deleted = await deleteServerJob(id);
    if (!deleted) {
      return NextResponse.json({ error: "Video not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[video-studio] delete error:", err);
    return NextResponse.json(
      { error: "Could not delete this video." },
      { status: 500 }
    );
  }
}
