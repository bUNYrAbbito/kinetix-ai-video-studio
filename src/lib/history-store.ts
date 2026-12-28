import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { isSafeJobId } from "@/lib/validation";
import type { ServerVideoJob, VideoJob } from "@/types/video";

const DATA_ROOT = path.join(process.cwd(), ".data");
const VIDEOS_DIR = path.join(DATA_ROOT, "videos");
const HISTORY_FILE = path.join(DATA_ROOT, "history.json");

let writeQueue: Promise<unknown> = Promise.resolve();

function runSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

export function createJobId(prefix = "clip"): string {
  return `${prefix}_${randomBytes(8).toString("hex")}`;
}

/** Strips all internal server/API/model metadata before returning to the browser. */
export function toPublicJob(job: ServerVideoJob): VideoJob {
  return {
    id: job.id,
    prompt: job.prompt,
    originalPrompt: job.originalPrompt,
    negativePrompt: job.negativePrompt,
    generationMode: job.generationMode,
    aspectRatio: job.aspectRatio,
    resolution: job.resolution,
    durationSeconds: job.durationSeconds,
    style: job.style,
    cameraMotion: job.cameraMotion,
    status: job.status,
    progress: job.progress,
    statusMessage: job.statusMessage,
    videoUrl: job.videoUrl,
    mimeType: job.mimeType,
    thumbnailUrl: job.thumbnailUrl,
    sourceImageName: job.sourceImageName,
    error: job.error,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
  };
}

export async function ensureDataDirs(): Promise<void> {
  await fs.mkdir(VIDEOS_DIR, { recursive: true });
}

export function resolveVideoPath(id: string): string {
  if (!isSafeJobId(id)) {
    throw new Error("Invalid video identifier.");
  }
  const candidate = path.resolve(VIDEOS_DIR, `${id}.mp4`);
  const allowedRoot = path.resolve(VIDEOS_DIR);
  if (!candidate.startsWith(`${allowedRoot}${path.sep}`)) {
    throw new Error("Invalid video path.");
  }
  return candidate;
}

async function readHistoryInternal(): Promise<ServerVideoJob[]> {
  try {
    const raw = await fs.readFile(HISTORY_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ServerVideoJob[]) : [];
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr.code === "ENOENT") {
      return [];
    }
    throw err;
  }
}

async function writeHistoryInternal(jobs: ServerVideoJob[]): Promise<void> {
  await ensureDataDirs();
  const tempFile = `${HISTORY_FILE}.${randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(jobs, null, 2), "utf8");
  await fs.rename(tempFile, HISTORY_FILE);
}

export async function listServerJobs(): Promise<ServerVideoJob[]> {
  const jobs = await readHistoryInternal();
  return [...jobs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export async function getServerJob(id: string): Promise<ServerVideoJob | null> {
  if (!isSafeJobId(id)) return null;
  const jobs = await readHistoryInternal();
  return jobs.find((job) => job.id === id) ?? null;
}

export async function upsertServerJob(
  job: ServerVideoJob
): Promise<ServerVideoJob> {
  return runSerialized(async () => {
    const jobs = await readHistoryInternal();
    const idx = jobs.findIndex((item) => item.id === job.id);
    if (idx >= 0) {
      jobs[idx] = job;
    } else {
      jobs.unshift(job);
    }
    const trimmed = jobs.slice(0, 120);
    await writeHistoryInternal(trimmed);
    return job;
  });
}

export async function updateServerJob(
  id: string,
  updater: (existing: ServerVideoJob) => ServerVideoJob
): Promise<ServerVideoJob | null> {
  return runSerialized(async () => {
    const jobs = await readHistoryInternal();
    const idx = jobs.findIndex((item) => item.id === id);
    if (idx < 0) return null;
    const updated = updater(jobs[idx]);
    jobs[idx] = updated;
    await writeHistoryInternal(jobs);
    return updated;
  });
}

export async function deleteServerJob(id: string): Promise<boolean> {
  if (!isSafeJobId(id)) return false;
  return runSerialized(async () => {
    const jobs = await readHistoryInternal();
    const filtered = jobs.filter((item) => item.id !== id);
    const existed = filtered.length !== jobs.length;
    if (existed) {
      await writeHistoryInternal(filtered);
    }
    try {
      const videoPath = resolveVideoPath(id);
      await fs.unlink(videoPath);
    } catch {
      // Missing file cleanup ignored
    }
    return existed;
  });
}

export async function saveVideoBuffer(
  id: string,
  buffer: Buffer
): Promise<string> {
  await ensureDataDirs();
  const target = resolveVideoPath(id);
  const tempPath = `${target}.${randomBytes(4).toString("hex")}.tmp`;
  await fs.writeFile(tempPath, buffer);
  await fs.rename(tempPath, target);
  return target;
}
