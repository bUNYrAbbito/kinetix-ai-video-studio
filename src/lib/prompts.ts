import {
  CAMERA_PRESETS,
  DEFAULT_NEGATIVE_PROMPT,
  STYLE_PRESETS,
} from "@/lib/presets";
import type {
  CameraMotionId,
  EnhancePromptResponse,
  GenerationMode,
  StylePresetId,
} from "@/types/video";

export function composeFinalPrompt(
  prompt: string,
  style: StylePresetId,
  cameraMotion: CameraMotionId
): string {
  const parts: string[] = [prompt.trim()];
  const stylePreset = STYLE_PRESETS.find((s) => s.id === style);
  const cameraPreset = CAMERA_PRESETS.find((c) => c.id === cameraMotion);

  if (cameraPreset?.promptHint) {
    parts.push(cameraPreset.promptHint);
  }
  if (stylePreset?.promptSuffix) {
    parts.push(stylePreset.promptSuffix);
  }

  return parts.filter(Boolean).join(", ");
}

export function inferStyleFromPrompt(prompt: string): StylePresetId {
  const p = prompt.toLowerCase();
  if (/anime|ghibli|manga|cel.?shad|shinkai/.test(p)) return "anime";
  if (/cyberpunk|neon|synthwave|hologram|blade.?runner|futuristic city/.test(p))
    return "cyberpunk";
  if (/3d|octane|blender|pixar|unreal|isometric|clay/.test(p))
    return "3d-render";
  if (/vintage|retro|35mm|90s|80s|nostalgic|kodak|grain/.test(p))
    return "vintage-35mm";
  if (/wildlife|documentary|national geographic|mountain|nature|valley|forest/.test(p))
    return "documentary";
  if (/macro|product|watch|perfume|studio shot|commercial|photoreal/.test(p))
    return "photorealistic";
  return "cinematic";
}

export function inferCameraFromPrompt(prompt: string): CameraMotionId {
  const p = prompt.toLowerCase();
  if (/drone|aerial|bird.?s eye|sky|flyover|peaks|valley/.test(p))
    return "aerial-drone";
  if (/orbit|circle|360|turntable|around/.test(p)) return "orbit";
  if (/time.?lapse|hyper.?lapse|sunset to night|clouds racing/.test(p))
    return "timelapse";
  if (/handheld|street|documentary|crowd|walk/.test(p)) return "handheld";
  if (/train|car|run|chase|follow|lateral/.test(p)) return "tracking-shot";
  if (/tripod|static|locked|still/.test(p)) return "static-tripod";
  return "slow-dolly-in";
}

export function enhancePromptLocally(params: {
  prompt: string;
  style: StylePresetId;
  cameraMotion: CameraMotionId;
  generationMode: GenerationMode;
}): EnhancePromptResponse {
  const base = params.prompt.trim().replace(/\.+$/, "");
  const suggestedStyle =
    params.style !== "none" ? params.style : inferStyleFromPrompt(base);
  const suggestedCamera =
    params.cameraMotion !== "auto"
      ? params.cameraMotion
      : inferCameraFromPrompt(base);

  const styleObj = STYLE_PRESETS.find((s) => s.id === suggestedStyle);
  const cameraObj = CAMERA_PRESETS.find((c) => c.id === suggestedCamera);

  const motionPrefix =
    params.generationMode === "i2v"
      ? "Bring the reference image to life naturally:"
      : "Cinematic establishing shot:";

  const lightingClause =
    suggestedStyle === "cyberpunk"
      ? "illuminated by vivid cyan and magenta rim lighting reflected across damp surfaces with subtle drifting haze"
      : suggestedStyle === "anime"
        ? "bathed in radiant layered sky light with soft wind-swept particles and expressive cloud depth"
        : suggestedStyle === "vintage-35mm"
          ? "wrapped in warm golden halation, deep velvety shadows, and tactile film grain"
          : "sculpted by directional golden-hour key light, crisp atmospheric depth, and natural airborne motes";

  const audioClause =
    "accompanied by subtle, spatially grounded ambient sound design matching the environment";

  const enhanced = [
    `${motionPrefix} ${base}.`,
    cameraObj?.promptHint
      ? `Camera executes a ${cameraObj.promptHint}.`
      : "Camera glides smoothly with steady stabilization.",
    `Scene is ${lightingClause}.`,
    styleObj?.promptSuffix ? `${styleObj.promptSuffix}.` : "",
    `${audioClause}.`,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    enhancedPrompt: enhanced,
    negativePrompt: DEFAULT_NEGATIVE_PROMPT,
    suggestedStyle,
    suggestedCamera,
  };
}
