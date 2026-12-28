"use client";

import React, { useMemo, useState } from "react";
import { Download, Film, Play, Search, Trash2, Wand2 } from "lucide-react";
import { formatRelativeTime, triggerVideoDownload } from "@/lib/format";
import type { VideoJob } from "@/types/video";

type GalleryFilter = "all" | "t2v" | "i2v" | "16:9" | "9:16";

interface GalleryViewProps {
  jobs: VideoJob[];
  onOpenInStudio: (job: VideoJob) => void;
  onRemixJob: (job: VideoJob) => void;
  onDeleteJob: (job: VideoJob) => void;
}

const FILTER_OPTIONS: Array<{ id: GalleryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "t2v", label: "Text" },
  { id: "i2v", label: "Image" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
];

export function GalleryView({
  jobs,
  onOpenInStudio,
  onRemixJob,
  onDeleteJob,
}: GalleryViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GalleryFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((job) => {
      if (filter === "t2v" && job.generationMode !== "t2v") return false;
      if (filter === "i2v" && job.generationMode !== "i2v") return false;
      if (filter === "16:9" && job.aspectRatio !== "16:9") return false;
      if (filter === "9:16" && job.aspectRatio !== "9:16") return false;
      if (q) {
        return (
          job.prompt.toLowerCase().includes(q) ||
          job.style.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [jobs, query, filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.07] bg-[#0f1016]/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your videos…"
            className="w-full rounded-xl border border-white/[0.08] bg-black/40 py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-medium transition ${
                filter === opt.id
                  ? "bg-white/12 text-white"
                  : "bg-white/[0.03] text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#0b0c12]/60 p-8 text-center">
          <Film className="mb-3 h-7 w-7 text-zinc-500" />
          <h3 className="text-sm font-semibold text-white">
            {jobs.length === 0 ? "No videos yet" : "No matching videos"}
          </h3>
          <p className="mt-1 max-w-xs text-xs text-zinc-500">
            {jobs.length === 0
              ? "Videos you create will appear here."
              : "Try another search or filter."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((job) => (
            <article
              key={job.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0f1016] transition hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => onOpenInStudio(job)}
                className="relative aspect-video w-full overflow-hidden bg-black text-left"
              >
                {job.videoUrl && job.status === "completed" ? (
                  <video
                    src={job.videoUrl}
                    poster={job.thumbnailUrl}
                    muted
                    loop
                    playsInline
                    onMouseEnter={(e) => {
                      void e.currentTarget.play().catch(() => undefined);
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.pause();
                      e.currentTarget.currentTime = 0;
                    }}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                ) : job.thumbnailUrl ? (
                  <img
                    src={job.thumbnailUrl}
                    alt={job.prompt}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-zinc-500">
                    <Play className="h-6 w-6" />
                  </div>
                )}

                <span className="pointer-events-none absolute right-2.5 top-2.5 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-[10px] text-zinc-200">
                  {job.aspectRatio} · {job.durationSeconds}s
                </span>
              </button>

              <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                <div>
                  <p className="line-clamp-2 text-xs leading-relaxed text-zinc-200">
                    {job.prompt}
                  </p>
                  <p className="mt-1 text-[10.5px] text-zinc-500">
                    {formatRelativeTime(job.createdAt)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRemixJob(job)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/10"
                    >
                      <Wand2 className="h-3 w-3" />
                      Reuse
                    </button>
                    {job.videoUrl && job.status === "completed" && (
                      <button
                        type="button"
                        onClick={() =>
                          triggerVideoDownload(
                            job.videoUrl!,
                            job.prompt.slice(0, 40),
                            job.mimeType
                          )
                        }
                        className="inline-flex items-center justify-center rounded-lg bg-white/[0.05] p-1.5 text-zinc-200 transition hover:bg-white/10"
                        aria-label="Download video"
                      >
                        <Download className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteJob(job)}
                    className="inline-flex items-center justify-center rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                    aria-label="Delete video"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
