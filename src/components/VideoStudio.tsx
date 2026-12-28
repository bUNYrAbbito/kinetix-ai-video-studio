"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  Sparkles,
  Type,
  Undo2,
  Wand2,
  X,
} from "lucide-react";
import { CinemaStage } from "@/components/CinemaStage";
import { GalleryView } from "@/components/GalleryView";
import { Header, type StudioTab } from "@/components/Header";
import { ImageUploadZone } from "@/components/ImageUploadZone";
import { renderDemoVideo } from "@/lib/demo-renderer";
import {
  deleteDemoJob,
  loadDemoJobs,
  saveDemoJob,
} from "@/lib/demo-storage";
import { CAMERA_PRESETS, STYLE_PRESETS, type PromptIdea } from "@/lib/presets";
import type {
  AspectRatio,
  CameraMotionId,
  DurationSeconds,
  EnhancePromptResponse,
  GenerationMode,
  StylePresetId,
  UploadedImagePayload,
  VideoJob,
} from "@/types/video";

interface ToastMessage {
  id: number;
  tone: "info" | "success" | "error";
  text: string;
}

const SIMPLE_STYLES: StylePresetId[] = [
  "none",
  "cinematic",
  "photorealistic",
  "anime",
  "cyberpunk",
  "3d-render",
];

export function VideoStudio() {
  const [activeTab, setActiveTab] = useState<StudioTab>("studio");

  // Clean, simple form state
  const [generationMode, setGenerationMode] = useState<GenerationMode>("t2v");
  const [prompt, setPrompt] = useState("");
  const [previousPrompt, setPreviousPrompt] = useState<string | null>(null);
  const [negativePrompt, setNegativePrompt] = useState("");
  const [referenceImage, setReferenceImage] =
    useState<UploadedImagePayload | null>(null);
  const [style, setStyle] = useState<StylePresetId>("cinematic");
  const [cameraMotion, setCameraMotion] = useState<CameraMotionId>("auto");
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("16:9");
  const [durationSeconds, setDurationSeconds] = useState<DurationSeconds>(6);
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  // Operational state
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeJob, setActiveJob] = useState<VideoJob | null>(null);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const localIdsRef = useRef<Set<string>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "info") => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), tone, text });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 3800);
    },
    []
  );

  useEffect(() => {
    let cancelled = false;

    const bootstrap = async () => {
      try {
        const [histRes, savedLocal] = await Promise.all([
          fetch("/api/history"),
          loadDemoJobs().catch(() => []),
        ]);

        if (cancelled) return;

        const serverJobs: VideoJob[] = histRes.ok
          ? ((await histRes.json()) as { jobs?: VideoJob[] }).jobs ?? []
          : [];

        savedLocal.forEach((rec) => {
          localIdsRef.current.add(rec.job.id);
          if (rec.objectUrl) objectUrlsRef.current.add(rec.objectUrl);
        });

        const merged = [
          ...serverJobs,
          ...savedLocal.map((rec) => rec.job),
        ].sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        setJobs(merged);
      } catch {
        // Keep clean defaults
      }
    };

    void bootstrap();

    const urlsAtMount = objectUrlsRef.current;
    return () => {
      cancelled = true;
      abortRef.current?.abort();
      if (pollTimerRef.current) window.clearInterval(pollTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      urlsAtMount.forEach((url) => URL.revokeObjectURL(url));
      urlsAtMount.clear();
    };
  }, []);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (jobId: string) => {
      stopPolling();

      const pollOnce = async () => {
        try {
          const res = await fetch(`/api/jobs/${encodeURIComponent(jobId)}`);
          const data = (await res.json()) as { job?: VideoJob; error?: string };
          if (!res.ok || !data.job) {
            throw new Error(
              data.error || "Could not check your video status."
            );
          }
          const updated = data.job;
          setActiveJob(updated);
          setJobs((prev) =>
            prev.map((j) => (j.id === updated.id ? updated : j))
          );

          if (updated.status === "completed") {
            stopPolling();
            setIsGenerating(false);
            showToast("Your video is ready.", "success");
          } else if (updated.status === "failed") {
            stopPolling();
            setIsGenerating(false);
            showToast(
              updated.error || "We couldn't create this video right now.",
              "error"
            );
          }
        } catch (err) {
          stopPolling();
          setIsGenerating(false);
          const msg =
            err instanceof Error
              ? err.message
              : "Something went wrong. Please try again.";
          setActiveJob((prev) =>
            prev && prev.id === jobId
              ? { ...prev, status: "failed", error: msg }
              : prev
          );
          showToast(msg, "error");
        }
      };

      pollTimerRef.current = window.setInterval(() => {
        void pollOnce();
      }, 4500);
    },
    [showToast, stopPolling]
  );

  const handleImprovePrompt = async () => {
    if (prompt.trim().length < 3) {
      showToast("Write a short idea first.", "error");
      return;
    }
    setIsEnhancing(true);
    try {
      const res = await fetch("/api/enhance-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: prompt.trim(),
          style,
          cameraMotion,
          generationMode,
          aspectRatio,
          hasReferenceImage: Boolean(referenceImage),
        }),
      });
      const data = (await res.json()) as EnhancePromptResponse & {
        error?: string;
      };
      if (!res.ok || data.error) {
        throw new Error(data.error || "Could not improve prompt right now.");
      }

      setPreviousPrompt(prompt);
      setPrompt(data.enhancedPrompt);
      if (data.negativePrompt) setNegativePrompt(data.negativePrompt);
      if (style === "none" && data.suggestedStyle) {
        setStyle(data.suggestedStyle);
      }
      if (cameraMotion === "auto" && data.suggestedCamera) {
        setCameraMotion(data.suggestedCamera);
      }
      showToast("Prompt improved.", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not improve prompt.",
        "error"
      );
    } finally {
      setIsEnhancing(false);
    }
  };

  const runGeneration = useCallback(async () => {
    const targetPrompt = prompt.trim();

    if (targetPrompt.length < 3) {
      showToast("Please describe the video you want to create.", "error");
      return;
    }
    if (generationMode === "i2v" && !referenceImage) {
      showToast("Please upload an image first.", "error");
      return;
    }

    abortRef.current?.abort();
    stopPolling();
    const controller = new AbortController();
    abortRef.current = controller;

    setActiveTab("studio");
    setIsGenerating(true);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: targetPrompt,
          originalPrompt: previousPrompt ?? undefined,
          negativePrompt: negativePrompt.trim() || undefined,
          generationMode,
          aspectRatio,
          resolution: "720p",
          durationSeconds,
          style,
          cameraMotion,
          image:
            generationMode === "i2v" && referenceImage
              ? {
                  base64: referenceImage.base64,
                  mimeType: referenceImage.mimeType,
                  fileName: referenceImage.fileName,
                }
              : undefined,
        }),
      });

      const data = (await res.json()) as {
        job?: VideoJob;
        localRender?: boolean;
        error?: string;
      };
      if (!res.ok || !data.job) {
        throw new Error(data.error || "Could not start video creation.");
      }

      const initialJob = data.job;
      setActiveJob(initialJob);
      setJobs((prev) => [
        initialJob,
        ...prev.filter((j) => j.id !== initialJob.id),
      ]);

      if (data.localRender) {
        const result = await renderDemoVideo({
          prompt: targetPrompt,
          aspectRatio,
          resolution: "720p",
          durationSeconds,
          style,
          cameraMotion,
          referenceImageDataUrl:
            generationMode === "i2v" ? referenceImage?.dataUrl : undefined,
          signal: controller.signal,
          onProgress: (progress, statusMessage) => {
            setActiveJob((prev) =>
              prev && prev.id === initialJob.id
                ? { ...prev, progress, statusMessage }
                : prev
            );
            setJobs((prev) =>
              prev.map((j) =>
                j.id === initialJob.id ? { ...j, progress, statusMessage } : j
              )
            );
          },
        });

        const objectUrl = URL.createObjectURL(result.blob);
        objectUrlsRef.current.add(objectUrl);
        localIdsRef.current.add(initialJob.id);

        const finishedJob: VideoJob = {
          ...initialJob,
          status: "completed",
          progress: 100,
          statusMessage: "Video ready.",
          videoUrl: objectUrl,
          mimeType: result.mimeType,
          thumbnailUrl: result.thumbnailDataUrl,
          completedAt: new Date().toISOString(),
        };

        await saveDemoJob(finishedJob, result.blob, result.thumbnailDataUrl).catch(
          () => undefined
        );
        setActiveJob(finishedJob);
        setJobs((prev) =>
          prev.map((j) => (j.id === finishedJob.id ? finishedJob : j))
        );
        setIsGenerating(false);
        showToast("Your video is ready.", "success");
        return;
      }

      if (initialJob.status === "completed") {
        setIsGenerating(false);
        showToast("Your video is ready.", "success");
        return;
      }

      startPolling(initialJob.id);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setIsGenerating(false);
        setActiveJob(null);
        showToast("Cancelled.", "info");
        return;
      }
      const message =
        err instanceof Error
          ? err.message
          : "We couldn't create this video right now.";
      setIsGenerating(false);
      setActiveJob((prev) =>
        prev && prev.status === "processing"
          ? { ...prev, status: "failed", error: message }
          : prev
      );
      showToast(message, "error");
    }
  }, [
    aspectRatio,
    cameraMotion,
    durationSeconds,
    generationMode,
    negativePrompt,
    previousPrompt,
    prompt,
    referenceImage,
    showToast,
    startPolling,
    stopPolling,
    style,
  ]);

  const handleCancelGeneration = () => {
    abortRef.current?.abort();
    stopPolling();
    setIsGenerating(false);
    setActiveJob((prev) => {
      if (prev?.status === "processing") {
        setJobs((list) => list.filter((j) => j.id !== prev.id));
        return null;
      }
      return prev;
    });
    showToast("Cancelled.", "info");
  };

  const handleApplyIdea = (idea: PromptIdea) => {
    setGenerationMode("t2v");
    setPreviousPrompt(null);
    setPrompt(idea.prompt);
    setStyle(idea.style);
    setCameraMotion(idea.cameraMotion);
    setAspectRatio(idea.aspectRatio);
  };

  const handleRemixJob = (job: VideoJob) => {
    setActiveTab("studio");
    setPreviousPrompt(null);
    setPrompt(job.prompt);
    setNegativePrompt(job.negativePrompt ?? "");
    setStyle(job.style);
    setCameraMotion(job.cameraMotion);
    setAspectRatio(job.aspectRatio);
    setDurationSeconds(job.durationSeconds);
    setGenerationMode(
      job.generationMode === "i2v" && !referenceImage
        ? "t2v"
        : job.generationMode
    );
    showToast("Loaded into studio.", "info");
  };

  const handleDeleteJob = async (job: VideoJob) => {
    if (localIdsRef.current.has(job.id)) {
      await deleteDemoJob(job.id).catch(() => undefined);
      localIdsRef.current.delete(job.id);
      if (job.videoUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(job.videoUrl);
        objectUrlsRef.current.delete(job.videoUrl);
      }
    } else {
      await fetch(`/api/jobs/${encodeURIComponent(job.id)}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }

    setJobs((prev) => prev.filter((j) => j.id !== job.id));
    setActiveJob((prev) => (prev?.id === job.id ? null : prev));
    showToast("Video removed.", "info");
  };

  const styleOptions = STYLE_PRESETS.filter((s) =>
    SIMPLE_STYLES.includes(s.id)
  );

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        galleryCount={jobs.length}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {activeTab === "studio" ? (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[370px_minmax(0,1fr)]">
            {/* Simple Creator Panel */}
            <section className="flex flex-col gap-5 rounded-2xl border border-white/[0.08] bg-[#0f1016]/90 p-5 shadow-2xl shadow-black/35 lg:sticky lg:top-[88px] lg:self-start">
              {/* Mode Toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.07] bg-black/40 p-1">
                <button
                  type="button"
                  onClick={() => setGenerationMode("t2v")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                    generationMode === "t2v"
                      ? "bg-white/10 text-white shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                  Text to Video
                </button>
                <button
                  type="button"
                  onClick={() => setGenerationMode("i2v")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
                    generationMode === "i2v"
                      ? "bg-white/10 text-white shadow-sm"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  Image to Video
                </button>
              </div>

              {generationMode === "i2v" && (
                <ImageUploadZone
                  image={referenceImage}
                  onChange={setReferenceImage}
                  disabled={isGenerating}
                />
              )}

              {/* Prompt */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="prompt-input"
                    className="text-xs font-medium text-zinc-200"
                  >
                    Describe your video
                  </label>
                  <div className="flex items-center gap-1.5">
                    {previousPrompt !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setPrompt(previousPrompt);
                          setPreviousPrompt(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-300 transition hover:bg-white/10"
                      >
                        <Undo2 className="h-3 w-3" />
                        Undo
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleImprovePrompt()}
                      disabled={isEnhancing || isGenerating}
                      className="inline-flex items-center gap-1 rounded-md border border-violet-400/25 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
                    >
                      {isEnhancing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Wand2 className="h-3 w-3" />
                      )}
                      Improve
                    </button>
                  </div>
                </div>

                <textarea
                  id="prompt-input"
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                      e.preventDefault();
                      void runGeneration();
                    }
                  }}
                  maxLength={2000}
                  disabled={isGenerating}
                  placeholder={
                    generationMode === "i2v"
                      ? "How should this photo move? e.g. Gentle wind, slow zoom in"
                      : "e.g. Golden sunrise over snowy mountains with drifting clouds"
                  }
                  className="w-full resize-none rounded-xl border border-white/[0.09] bg-black/45 p-3 text-[13px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400/60 focus:outline-none focus:ring-2 focus:ring-violet-500/15 disabled:opacity-60"
                />
              </div>

              {/* Simple Style Selector */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-200">Style</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {styleOptions.map((preset) => {
                    const active = style === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setStyle(preset.id)}
                        disabled={isGenerating}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${
                          active
                            ? "border-violet-400/70 bg-violet-500/15 text-white"
                            : "border-white/[0.07] bg-white/[0.025] text-zinc-400 hover:border-white/15 hover:text-zinc-200"
                        }`}
                      >
                        {preset.id === "cyberpunk" ? "Neon" : preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Format & Length */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-200">
                    Format
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["16:9", "9:16"] as AspectRatio[]).map((ratio) => (
                      <button
                        key={ratio}
                        type="button"
                        onClick={() => setAspectRatio(ratio)}
                        disabled={isGenerating}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border py-2 text-[11px] font-medium transition ${
                          aspectRatio === ratio
                            ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100"
                            : "border-white/[0.07] bg-white/[0.025] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {ratio === "16:9" ? (
                          <RectangleHorizontal className="h-3.5 w-3.5" />
                        ) : (
                          <RectangleVertical className="h-3.5 w-3.5" />
                        )}
                        {ratio}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-200">
                    Length
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {([4, 6, 8] as DurationSeconds[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSeconds(sec)}
                        disabled={isGenerating}
                        className={`rounded-lg border py-2 font-mono text-[11px] font-medium transition ${
                          durationSeconds === sec
                            ? "border-cyan-400/50 bg-cyan-500/15 text-cyan-100"
                            : "border-white/[0.07] bg-white/[0.025] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Minimal optional controls */}
              <div className="border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => setShowMoreOptions((prev) => !prev)}
                  className="flex w-full items-center justify-between text-xs text-zinc-400 transition hover:text-zinc-200"
                >
                  <span>More options</span>
                  {showMoreOptions ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {showMoreOptions && (
                  <div className="mt-3 space-y-3">
                    <div className="space-y-1">
                      <label
                        htmlFor="camera-select"
                        className="text-[11px] font-medium text-zinc-300"
                      >
                        Camera movement
                      </label>
                      <select
                        id="camera-select"
                        value={cameraMotion}
                        onChange={(e) =>
                          setCameraMotion(e.target.value as CameraMotionId)
                        }
                        disabled={isGenerating}
                        className="w-full rounded-lg border border-white/[0.09] bg-[#0b0c12] px-3 py-2 text-xs text-zinc-100 focus:border-violet-400/60 focus:outline-none"
                      >
                        {CAMERA_PRESETS.map((cam) => (
                          <option key={cam.id} value={cam.id}>
                            {cam.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="negative-prompt"
                        className="text-[11px] font-medium text-zinc-300"
                      >
                        Avoid in video
                      </label>
                      <input
                        id="negative-prompt"
                        type="text"
                        value={negativePrompt}
                        onChange={(e) => setNegativePrompt(e.target.value)}
                        placeholder="blurry, text, watermark"
                        className="w-full rounded-lg border border-white/[0.09] bg-black/45 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-violet-400/60 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Clean Primary CTA */}
              <button
                type="button"
                onClick={() => void runGeneration()}
                disabled={isGenerating || prompt.trim().length < 3}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_28px_rgba(99,102,241,0.3)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Create Video
                  </>
                )}
              </button>
            </section>

            {/* Video Stage */}
            <section>
              <CinemaStage
                activeJob={activeJob}
                previewAspectRatio={aspectRatio}
                isGenerating={isGenerating}
                recentJobs={jobs}
                onSelectJob={(job) => setActiveJob(job)}
                onCancelGeneration={handleCancelGeneration}
                onApplyIdea={handleApplyIdea}
                onRemixJob={handleRemixJob}
                onDeleteJob={(job) => void handleDeleteJob(job)}
              />
            </section>
          </div>
        ) : (
          <GalleryView
            jobs={jobs}
            onOpenInStudio={(job) => {
              setActiveJob(job);
              setActiveTab("studio");
            }}
            onRemixJob={handleRemixJob}
            onDeleteJob={(job) => void handleDeleteJob(job)}
          />
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-xs items-center gap-2.5 rounded-xl border border-white/10 bg-[#12131c]/95 px-4 py-2.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-xl">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              toast.tone === "success"
                ? "bg-emerald-400"
                : toast.tone === "error"
                  ? "bg-rose-400"
                  : "bg-cyan-400"
            }`}
          />
          <span className="leading-snug">{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 text-zinc-400 hover:text-white"
            aria-label="Dismiss"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
