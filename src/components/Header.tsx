"use client";

import React from "react";
import { LayoutGrid, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export type StudioTab = "studio" | "gallery";

interface HeaderProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  galleryCount: number;
}

export function Header({
  activeTab,
  onTabChange,
  galleryCount,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#07070a]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => onTabChange("studio")}
          className="flex items-center gap-2.5 text-left"
        >
          <BrandMark className="h-8 w-8 shrink-0" />
          <div className="leading-tight">
            <span className="block text-[15px] font-semibold tracking-tight text-white">
              Kinetix
            </span>
            <span className="block text-[11px] text-zinc-500">
              AI Video Studio
            </span>
          </div>
        </button>

        <nav
          className="flex items-center rounded-xl border border-white/[0.08] bg-white/[0.03] p-1"
          aria-label="Workspace navigation"
        >
          <button
            type="button"
            onClick={() => onTabChange("studio")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "studio"
                ? "bg-white/10 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Create
          </button>
          <button
            type="button"
            onClick={() => onTabChange("gallery")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
              activeTab === "gallery"
                ? "bg-white/10 text-white shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Library
            {galleryCount > 0 && (
              <span className="rounded-full bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                {galleryCount}
              </span>
            )}
          </button>
        </nav>
      </div>
    </header>
  );
}
