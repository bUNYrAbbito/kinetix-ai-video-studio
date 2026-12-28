import type {
  CameraMotionPreset,
  ModelOption,
  StylePreset,
} from "@/types/video";

export const VIDEO_MODELS: ModelOption[] = [
  {
    id: "gemini-omni-1.2-flash",
    label: "Gemini Omni 1.2 Flash",
    shortLabel: "Omni 1.2 Flash",
    apiKind: "omni",
    badge: "Default",
    description:
      "Fast multimodal video generation with native audio.",
  },
  {
    id: "veo-3.1-generate-001",
    label: "Veo 3.1 (Enterprise)",
    shortLabel: "Veo 3.1",
    apiKind: "veo",
    badge: "Enterprise",
    description:
      "Vertex AI / Enterprise video generation.",
  },
  {
    id: "veo-3.0-generate-001",
    label: "Veo 3.0 (Enterprise)",
    shortLabel: "Veo 3.0",
    apiKind: "veo",
    badge: "Enterprise",
    description:
      "Vertex AI / Enterprise Veo 3 model.",
  },
];

export function resolveModelOption(modelId: string): ModelOption {
  const found = VIDEO_MODELS.find((m) => m.id === modelId);
  if (found) return found;
  const isOmni = modelId.toLowerCase().includes("omni");
  return {
    id: modelId,
    label: modelId,
    shortLabel: modelId,
    apiKind: isOmni ? "omni" : "veo",
    badge: "Custom",
    description: isOmni
      ? "Custom Gemini Omni model via Interactions API."
      : "Custom Veo model via generateVideos API.",
  };
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "none",
    label: "Natural",
    promptSuffix: "",
    accentFrom: "#6366f1",
    accentTo: "#06b6d4",
    palette: ["#0f172a", "#312e81", "#06b6d4"],
  },
  {
    id: "cinematic",
    label: "Cinematic",
    promptSuffix:
      "shot on ARRI Alexa 65, anamorphic lens, shallow depth of field, volumetric lighting, rich film color grading, subtle grain",
    accentFrom: "#f59e0b",
    accentTo: "#6366f1",
    palette: ["#120c18", "#3b2314", "#f59e0b"],
  },
  {
    id: "photorealistic",
    label: "Photoreal",
    promptSuffix:
      "ultra-photorealistic raw footage, natural global illumination, crisp micro-textures, lifelike physics, 8k detail",
    accentFrom: "#10b981",
    accentTo: "#0ea5e9",
    palette: ["#0a1418", "#134e4a", "#38bdf8"],
  },
  {
    id: "anime",
    label: "Anime",
    promptSuffix:
      "high-budget Japanese theatrical anime aesthetic, Makoto Shinkai inspired sky lighting, painterly backgrounds, fluid 2D motion, luminous lens bloom",
    accentFrom: "#ec4899",
    accentTo: "#8b5cf6",
    palette: ["#140c24", "#581c87", "#f472b6"],
  },
  {
    id: "cyberpunk",
    label: "Cyberpunk",
    promptSuffix:
      "rain-slicked futuristic neon metropolis, cyan and magenta reflections, atmospheric haze, holographic signage, high contrast night cinematography",
    accentFrom: "#06b6d4",
    accentTo: "#ec4899",
    palette: ["#050816", "#164e63", "#e879f9"],
  },
  {
    id: "3d-render",
    label: "3D Render",
    promptSuffix:
      "Octane and Unreal Engine 5 stylized 3D render, subsurface scattering, clean ray-traced reflections, smooth physical animation, studio rim lighting",
    accentFrom: "#8b5cf6",
    accentTo: "#3b82f6",
    palette: ["#0e0a1f", "#3730a3", "#a78bfa"],
  },
  {
    id: "documentary",
    label: "Documentary",
    promptSuffix:
      "authentic National Geographic style documentary footage, natural daylight, organic camera presence, honest textures and atmospheric realism",
    accentFrom: "#84cc16",
    accentTo: "#0d9488",
    palette: ["#0b1410", "#365314", "#2dd4bf"],
  },
  {
    id: "vintage-35mm",
    label: "35mm Film",
    promptSuffix:
      "nostalgic Kodak Portra 400 35mm celluloid film, warm halation, authentic organic grain, gentle lens flare, timeless muted shadows",
    accentFrom: "#f97316",
    accentTo: "#a855f7",
    palette: ["#18100d", "#7c2d12", "#fbbf24"],
  },
];

export const CAMERA_PRESETS: CameraMotionPreset[] = [
  {
    id: "auto",
    label: "Auto",
    promptHint: "",
  },
  {
    id: "slow-dolly-in",
    label: "Slow Dolly In",
    promptHint: "smooth slow dolly-in camera movement toward the subject",
  },
  {
    id: "aerial-drone",
    label: "Aerial Drone",
    promptHint: "sweeping cinematic aerial drone flyover shot",
  },
  {
    id: "orbit",
    label: "360 Orbit",
    promptHint: "fluid orbital tracking shot circling smoothly around the subject",
  },
  {
    id: "tracking-shot",
    label: "Tracking Shot",
    promptHint: "dynamic gimbal tracking shot following the motion laterally",
  },
  {
    id: "handheld",
    label: "Handheld",
    promptHint: "intimate subtle handheld camera sway for raw cinematic presence",
  },
  {
    id: "static-tripod",
    label: "Locked Tripod",
    promptHint: "steady locked-off tripod composition letting natural scene motion breathe",
  },
  {
    id: "timelapse",
    label: "Time-lapse",
    promptHint: "accelerated smooth motion time-lapse capturing light and atmospheric shifts",
  },
];

export interface PromptIdea {
  title: string;
  tag: string;
  prompt: string;
  style: StylePreset["id"];
  cameraMotion: CameraMotionPreset["id"];
  aspectRatio: "16:9" | "9:16";
}

export const PROMPT_IDEAS: PromptIdea[] = [
  {
    title: "Himalayan Sunrise",
    tag: "Nature",
    prompt:
      "Golden sunrise breaking through misty snow-capped Himalayan peaks, ribbons of low clouds drifting across a serene emerald valley, crisp alpine wind rippling prayer flags",
    style: "documentary",
    cameraMotion: "aerial-drone",
    aspectRatio: "16:9",
  },
  {
    title: "Neon Rain Tokyo",
    tag: "Cyberpunk",
    prompt:
      "A lone traveler with a glowing translucent umbrella crossing a rain-soaked Tokyo alley at midnight, vibrant cyan and magenta neon reflections shimmering on wet asphalt, rising ramen stall steam",
    style: "cyberpunk",
    cameraMotion: "slow-dolly-in",
    aspectRatio: "16:9",
  },
  {
    title: "Luxury Watch Macro",
    tag: "Product",
    prompt:
      "Macro studio commercial of a sapphire-glass mechanical skeleton watch floating in dark velvet space, micro gears catching warm golden rim light and subtle drifting dust motes",
    style: "photorealistic",
    cameraMotion: "orbit",
    aspectRatio: "9:16",
  },
  {
    title: "Anime Monsoon Train",
    tag: "Anime",
    prompt:
      "A pastel coastal commuter train gliding along sunlit ocean tracks right after a monsoon shower, towering cumulus clouds reflecting on glass windows, cherry petals carried by the breeze",
    style: "anime",
    cameraMotion: "tracking-shot",
    aspectRatio: "16:9",
  },
  {
    title: "Bioluminescent Reef",
    tag: "Sci-Fi",
    prompt:
      "Translucent electric-blue jellyfish drifting gracefully through a deep twilight ocean canyon, glowing coral spores twinkling like underwater stars, soft sunbeams piercing from above",
    style: "cinematic",
    cameraMotion: "slow-dolly-in",
    aspectRatio: "9:16",
  },
  {
    title: "Old Delhi Golden Hour",
    tag: "Street",
    prompt:
      "Warm amber golden-hour sunlight streaming through narrow heritage arches in Old Delhi, brass lamps glowing softly, spice market colors alive with gentle bustling movement",
    style: "vintage-35mm",
    cameraMotion: "handheld",
    aspectRatio: "16:9",
  },
];

export const DEFAULT_NEGATIVE_PROMPT =
  "blurry, low resolution, jittery flicker, distorted faces, warped hands, watermarks, text overlays, artifacts, overexposed";
