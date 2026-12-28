"use client";

import React, { useRef, useState } from "react";
import { ImagePlus, Replace, Trash2, UploadCloud } from "lucide-react";
import { fileToBase64 } from "@/lib/format";
import { MAX_IMAGE_BYTES } from "@/lib/validation";
import type { UploadedImagePayload } from "@/types/video";

interface ImageUploadZoneProps {
  image: UploadedImagePayload | null;
  onChange: (image: UploadedImagePayload | null) => void;
  disabled?: boolean;
}

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export function ImageUploadZone({
  image,
  onChange,
  disabled,
}: ImageUploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setError("Please upload a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Image is larger than 8 MB. Please select a smaller file.");
      return;
    }

    try {
      const encoded = await fileToBase64(file);
      onChange({
        base64: encoded.base64,
        mimeType: file.type as UploadedImagePayload["mimeType"],
        fileName: file.name,
        dataUrl: encoded.dataUrl,
        width: encoded.width,
        height: encoded.height,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read image.");
    }
  };

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-medium text-zinc-300">
          Photo
        </label>
        <span className="text-[10.5px] text-zinc-500">
          PNG, JPG, or WebP
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          void handleFile(f);
          e.target.value = "";
        }}
      />

      {image ? (
        <div className="group relative overflow-hidden rounded-xl border border-white/10 bg-black/50">
          <img
            src={image.dataUrl}
            alt={image.fileName}
            className="h-44 w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-3 pt-8">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white">
                {image.fileName}
              </p>
              {image.width && image.height && (
                <p className="font-mono text-[10px] text-zinc-300">
                  {image.width} × {image.height}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={openPicker}
                disabled={disabled}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/60 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 backdrop-blur transition hover:bg-white/15 disabled:opacity-50"
              >
                <Replace className="h-3 w-3" />
                Replace
              </button>
              <button
                type="button"
                onClick={() => onChange(null)}
                disabled={disabled}
                className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/15 p-1.5 text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-50"
                aria-label="Remove reference image"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={openPicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openPicker();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) void handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition ${
            dragging
              ? "border-cyan-400/70 bg-cyan-500/10"
              : "border-white/15 bg-white/[0.02] hover:border-violet-400/50 hover:bg-white/[0.04]"
          } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
        >
          <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-violet-300">
            {dragging ? (
              <UploadCloud className="h-5 w-5" />
            ) : (
              <ImagePlus className="h-5 w-5" />
            )}
          </div>
          <p className="text-xs font-medium text-zinc-200">
            Drop a photo here or click to upload
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Turn your photo into a short moving video
          </p>
        </div>
      )}

      {error && (
        <p className="text-[11px] font-medium text-rose-400">{error}</p>
      )}
    </div>
  );
}
