"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Download,
  Film,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Wand2,
} from "lucide-react";
import { formatElapsed, formatRelativeTime, triggerVideoDownload } from "@/lib/format";
import { PROMPT_IDEAS, type PromptIdea } from "@/lib/presets";
import type { AspectRatio, VideoJob } from "@/types/video";

interface CinemaStageProps {
  activeJob: VideoJob | null;
  previewAspectRatio: AspectRatio;
  isGenerating: boolean;
  recentJobs: VideoJob[];
  onSelectJob: (job: VideoJob) => void;
  onCancelGeneration: () => void;
  onApplyIdea: (idea: PromptIdea) => void;
  onRemixJob: (job: VideoJob) => void;
  onDeleteJob: (job: VideoJob) => void;
}

export function CinemaStage({
  activeJob,
  previewAspectRatio,
  isGenerating,
  recentJobs,
  onSelectJob,
  onCancelGeneration,
  onApplyIdea,
  onRemixJob,
  onDeleteJob,
}: CinemaStageProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isProcessing = activeJob?.status === "processing";

  useEffect(() => {
    if (!isProcessing) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isProcessing]);

  const elapsedSec =
    activeJob && isProcessing
      ? Math.max(
          0,
          Math.floor((nowMs - new Date(activeJob.createdAt).getTime()) / 1000)
        )
      : 0;

  const effectiveRatio = activeJob?.aspectRatio ?? previewAspectRatio;
  const isVertical = effectiveRatio === "9:16";

  const copyPrompt = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // Clipboard ignored
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Main Preview Frame */}
      <div className="relative flex min-h-[380px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0b0c12] p-5 sm:min-h-[460px] sm:p-7">
        {/* Processing State */}
        {activeJob && activeJob.status === "processing" && (
          <div
            className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#0e0f17] p-6 text-center ${
              isVertical
                ? "max-w-[290px] aspect-[9/16]"
                : "max-w-[680px] aspect-video"
            }`}
          >
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="animate-slow-pulse absolute -top-20 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-violet-600/20 blur-3xl" />
              <div className="animate-cinema-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.04] to-transparent" />
            </div>

            <div className="relative z-10 flex w-full max-w-sm flex-col items-center">
              <Loader2 className="mb-3.5 h-8 w-8 animate-spin text-violet-300" />
              <h3 className="text-sm font-semibold text-white">
                {activeJob.statusMessage || "Creating your video…"}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs text-zinc-400">
                {activeJob.prompt}
              </p>

              <div className="mt-5 w-full space-y-2">
                <div className="flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatElapsed(elapsedSec)}
                  </span>
                  <span className="text-zinc-200">{activeJob.progress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400 transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(8, activeJob.progress)}%` }}
                  />
                </div>
              </div>

              {isGenerating && (
                <button
                  type="button"
                  onClick={onCancelGeneration}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}

        {/* Completed Playback State */}
        {activeJob && activeJob.status === "completed" && activeJob.videoUrl && (
          <div className="flex w-full flex-col items-center">
            <div
              className={`relative overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/60 ${
                isVertical
                  ? "w-full max-w-[300px] aspect-[9/16]"
                  : "w-full max-w-[740px] aspect-video"
              }`}
            >
              <video
                key={activeJob.videoUrl}
                src={activeJob.videoUrl}
                controls
                autoPlay
                loop
                playsInline
                poster={activeJob.thumbnailUrl}
                className="h-full w-full bg-black object-contain"
              />
            </div>
          </div>
        )}

        {/* Error State */}
        {activeJob && activeJob.status === "failed" && (
          <div className="mx-auto max-w-sm rounded-2xl border border-rose-500/20 bg-rose-950/20 p-6 text-center">
            <AlertCircle className="mx-auto mb-3 h-8 w-8 text-rose-300" />
            <h3 className="text-sm font-semibold text-white">
              Something went wrong
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
              {activeJob.error ||
                "We couldn't create this video right now. Please try again."}
            </p>
            <button
              type="button"
              onClick={() => onRemixJob(activeJob)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Try Again
            </button>
          </div>
        )}

        {/* Clean Empty State */}
        {!activeJob && (
          <div className="flex w-full max-w-lg flex-col items-center text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.04] text-zinc-200">
              <Film className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-white sm:text-xl">
              Turn ideas into video
            </h2>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-zinc-400">
              Type a scene description or upload a photo on the left, then click Create Video.
            </p>

            <div className="mt-6 grid w-full grid-cols-1 gap-2.5 text-left sm:grid-cols-3">
              {PROMPT_IDEAS.slice(0, 3).map((idea) => (
                <button
                  key={idea.title}
                  type="button"
                  onClick={() => onApplyIdea(idea)}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3 transition hover:border-white/20 hover:bg-white/[0.05]"
                >
                  <p className="text-xs font-medium text-zinc-100">
                    {idea.title}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-zinc-500">
                    {idea.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Simple Action Bar for Completed Clip */}
      {activeJob && activeJob.status === "completed" && (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0f1016]/90 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-xs leading-relaxed text-zinc-200">
              {activeJob.prompt}
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              {activeJob.aspectRatio} · {activeJob.durationSeconds}s ·{" "}
              {formatRelativeTime(activeJob.createdAt)}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {activeJob.videoUrl && (
              <button
                type="button"
                onClick={() =>
                  triggerVideoDownload(
                    activeJob.videoUrl!,
                    activeJob.prompt.slice(0, 40),
                    activeJob.mimeType
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            )}

            <button
              type="button"
              onClick={() => onRemixJob(activeJob)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Reuse
            </button>

            <button
              type="button"
              onClick={() => void copyPrompt(activeJob.prompt)}
              className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-300 transition hover:bg-white/10"
              aria-label="Copy prompt"
              title="Copy prompt"
            >
              {copiedPrompt ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>

            {confirmDeleteId === activeJob.id ? (
              <div className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/15 px-2 py-1">
                <button
                  type="button"
                  onClick={() => {
                    onDeleteJob(activeJob);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-lg bg-rose-500 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-400"
                >
                  Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-1.5 py-1 text-[11px] text-zinc-300"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeJob.id)}
                className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] p-2 text-zinc-400 transition hover:border-rose-500/30 hover:bg-rose-500/15 hover:text-rose-300"
                aria-label="Delete video"
                title="Delete video"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Compact Recent Strip */}
      {recentJobs.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] font-medium text-zinc-500">Recent</p>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {recentJobs.slice(0, 6).map((job) => {
              const selected = activeJob?.id === job.id;
              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => onSelectJob(job)}
                  className={`group relative h-[72px] w-32 shrink-0 overflow-hidden rounded-xl border bg-zinc-950 text-left transition ${
                    selected
                      ? "border-violet-400/80 ring-2 ring-violet-500/20"
                      : "border-white/[0.08] hover:border-white/25"
                  }`}
                >
                  {job.thumbnailUrl ? (
                    <img
                      src={job.thumbnailUrl}
                      alt={job.prompt}
                      className="h-full w-full object-cover opacity-85 transition group-hover:opacity-100"
                    />
                  ) : job.videoUrl && job.status === "completed" ? (
                    <video
                      src={job.videoUrl}
                      muted
                      playsInline
                      className="h-full w-full object-cover opacity-80"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-white/[0.03] text-zinc-500">
                      {job.status === "processing" ? (
                        <Loader2 className="h-4 w-4 animate-spin text-violet-300" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 py-1">
                    <p className="truncate text-[10px] text-zinc-100">
                      {job.prompt}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
