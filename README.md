# Kinetix — AI Video Studio

A clean, dark-mode **Text-to-Video** and **Image-to-Video** web studio built with **Next.js 16 + TypeScript + Tailwind CSS**.

## Features

- **Simple Creator UI** — Minimal, customer-friendly workspace with zero internal or technical clutter.
- **Text to Video & Image to Video** — Write a scene description or upload a photo (PNG, JPG, WebP, up to 8 MB) to animate.
- **Prompt Improver** — Expands short English, Hindi, or Hinglish ideas into richer cinematic descriptions with 1-click Undo.
- **Format & Length Controls** — Supports `16:9` (landscape) and `9:16` (vertical) formats in `4s`, `6s`, or `8s` lengths, plus style presets and optional camera/exclude controls.
- **Video Library** — Searchable gallery with hover playback previews, filters, Reuse, Download, and Delete actions.
- **Server-Side Key Security** — API keys live strictly in `.env` on the server and are never exposed to the browser or API responses.

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and add your Google AI Studio key:
   ```env
   GEMINI_API_KEY=your_api_key_here
   GEMINI_TEXT_MODEL=gemini-4-hydrogen
   GEMINI_VIDEO_MODEL=gemini-omni-1.2-flash
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── config/route.ts
│   │   ├── enhance-prompt/route.ts
│   │   ├── generate/route.ts
│   │   ├── history/route.ts
│   │   ├── jobs/[id]/route.ts
│   │   └── videos/[id]/route.ts
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── BrandMark.tsx
│   ├── CinemaStage.tsx
│   ├── GalleryView.tsx
│   ├── Header.tsx
│   ├── ImageUploadZone.tsx
│   └── VideoStudio.tsx
├── lib/
│   ├── demo-renderer.ts
│   ├── demo-storage.ts
│   ├── format.ts
│   ├── gemini.ts
│   ├── history-store.ts
│   ├── presets.ts
│   ├── prompts.ts
│   └── validation.ts
└── types/
    └── video.ts
```

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Production build
- `npm run start` — Start production server
- `npm run typecheck` — TypeScript check
- `npm run lint` — ESLint check
