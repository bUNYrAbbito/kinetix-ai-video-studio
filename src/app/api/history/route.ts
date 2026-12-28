import { NextResponse } from "next/server";
import { listServerJobs, toPublicJob } from "@/lib/history-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const jobs = await listServerJobs();
    return NextResponse.json({ jobs: jobs.map(toPublicJob) });
  } catch (err) {
    console.error("[video-studio] history error:", err);
    return NextResponse.json(
      { error: "Could not load your videos right now." },
      { status: 500 }
    );
  }
}
