import { STYLE_PRESETS } from "@/lib/presets";
import type {
  AspectRatio,
  CameraMotionId,
  DurationSeconds,
  Resolution,
  StylePresetId,
} from "@/types/video";

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createSeededRandom(seed: number): () => number {
  let state = seed || 123456789;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode reference image."));
    img.src = src;
  });
}

function detectSceneKind(prompt: string, style: StylePresetId) {
  const p = prompt.toLowerCase();
  if (style === "cyberpunk" || /neon|cyber|tokyo|rain|city|street|night/.test(p)) {
    return "neon-rain" as const;
  }
  if (/ocean|sea|water|reef|jelly|underwater|wave|beach/.test(p)) {
    return "ocean" as const;
  }
  if (/mountain|himalaya|peak|valley|sunrise|sunset|cloud|drone|nature|forest/.test(p)) {
    return "mountain" as const;
  }
  if (/space|galaxy|nebula|planet|star|cosmos|sci.?fi|moon/.test(p)) {
    return "cosmos" as const;
  }
  return "aurora" as const;
}

export interface DemoRenderOptions {
  prompt: string;
  aspectRatio: AspectRatio;
  resolution: Resolution;
  durationSeconds: DurationSeconds;
  style: StylePresetId;
  cameraMotion: CameraMotionId;
  referenceImageDataUrl?: string;
  onProgress?: (progress: number, statusMessage: string) => void;
  signal?: AbortSignal;
}

export interface DemoRenderResult {
  blob: Blob;
  mimeType: string;
  thumbnailDataUrl: string;
}

export async function renderDemoVideo(
  options: DemoRenderOptions
): Promise<DemoRenderResult> {
  const {
    prompt,
    aspectRatio,
    resolution,
    durationSeconds,
    style,
    cameraMotion,
    referenceImageDataUrl,
    onProgress,
    signal,
  } = options;

  if (typeof document === "undefined" || typeof MediaRecorder === "undefined") {
    throw new Error(
      "Video creation is not supported in this browser. Please try Chrome, Edge, or Firefox."
    );
  }

  const baseHeight = resolution === "1080p" ? 720 : 540;
  const width =
    aspectRatio === "16:9"
      ? Math.round((baseHeight * 16) / 9)
      : Math.round((baseHeight * 9) / 16);
  const height = baseHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not prepare video canvas.");
  }

  let refImage: HTMLImageElement | null = null;
  if (referenceImageDataUrl) {
    onProgress?.(12, "Preparing your image…");
    refImage = await loadImage(referenceImageDataUrl);
  }

  const preset = STYLE_PRESETS.find((p) => p.id === style) ?? STYLE_PRESETS[1];
  const [cDark, cMid, cBright] = preset.palette;
  const sceneKind = detectSceneKind(prompt, style);
  const rng = createSeededRandom(hashString(`${prompt}:${style}:${aspectRatio}`));

  const particles = Array.from({ length: sceneKind === "neon-rain" ? 75 : 58 }, () => ({
    x: rng(),
    y: rng(),
    size: 0.8 + rng() * 2.8,
    speed: 0.04 + rng() * 0.16,
    drift: (rng() - 0.5) * 0.08,
    alpha: 0.2 + rng() * 0.65,
    hueShift: rng(),
  }));

  const ridgeHeights = Array.from({ length: 18 }, (_, i) => {
    const ridgeWave = Math.sin(i * 0.55 + rng() * 0.7) * 0.16;
    return 0.58 + ridgeWave + (rng() - 0.5) * 0.06;
  });

  const buildings = Array.from({ length: 16 }, () => ({
    x: rng(),
    w: 0.04 + rng() * 0.08,
    h: 0.2 + rng() * 0.45,
    tint: rng() > 0.5 ? preset.accentFrom : preset.accentTo,
  }));

  const mimeType = pickRecorderMimeType();
  const stream = canvas.captureStream(30);
  const recorder = mimeType
    ? new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 2_800_000,
      })
    : new MediaRecorder(stream);

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  let thumbnailDataUrl = "";
  const totalMs = durationSeconds * 1000;
  // Smooth real-time recording capped reasonably (4s/6s/8s)
  const startedAt = performance.now();

  const drawFrame = (progress: number) => {
    const t = progress;
    const smoothT = t * t * (3 - 2 * t);
    ctx.save();
    ctx.clearRect(0, 0, width, height);

    if (refImage) {
      // Genuine Ken Burns animation on the uploaded reference image
      const imgAspect = refImage.width / Math.max(1, refImage.height);
      const canvasAspect = width / height;
      let baseW = width;
      let baseH = height;
      if (imgAspect > canvasAspect) {
        baseW = height * imgAspect;
      } else {
        baseH = width / imgAspect;
      }

      let scale = 1.04 + smoothT * 0.14;
      let panX = Math.sin(t * Math.PI) * width * 0.025;
      let panY = 0;

      switch (cameraMotion) {
        case "slow-dolly-in":
          scale = 1.02 + smoothT * 0.2;
          panX = 0;
          break;
        case "aerial-drone":
          scale = 1.18 - smoothT * 0.12;
          panY = (0.5 - smoothT) * height * 0.04;
          break;
        case "orbit":
          scale = 1.14;
          panX = Math.sin(t * Math.PI * 2) * width * 0.035;
          panY = Math.cos(t * Math.PI * 2) * height * 0.02;
          break;
        case "tracking-shot":
          scale = 1.14;
          panX = (0.5 - smoothT) * width * 0.08;
          break;
        case "handheld":
          scale = 1.1;
          panX = Math.sin(t * 11) * width * 0.012 + Math.cos(t * 7) * width * 0.006;
          panY = Math.cos(t * 9) * height * 0.01;
          break;
        case "static-tripod":
          scale = 1.02;
          panX = 0;
          panY = 0;
          break;
        case "timelapse":
          scale = 1.0 + smoothT * 0.18;
          panX = (smoothT - 0.5) * width * 0.05;
          break;
        default:
          break;
      }

      const drawW = baseW * scale;
      const drawH = baseH * scale;
      const dx = (width - drawW) / 2 + panX;
      const dy = (height - drawH) / 2 + panY;
      ctx.drawImage(refImage, dx, dy, drawW, drawH);

      // Subtle cinematic color wash
      const wash = ctx.createLinearGradient(0, 0, width, height);
      wash.addColorStop(0, `${cMid}28`);
      wash.addColorStop(1, `${cBright}22`);
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
    } else {
      // Procedural cinematic scene
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, cDark);
      sky.addColorStop(0.56, cMid);
      sky.addColorStop(1, "#050508");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Volumetric sun / orbital light glow
      const orbX =
        width *
        (0.5 +
          Math.sin(t * Math.PI * (cameraMotion === "timelapse" ? 1.5 : 0.7) - 0.4) *
            0.22);
      const orbY =
        height *
        (sceneKind === "mountain"
          ? 0.44 - smoothT * 0.1
          : 0.34 + Math.cos(t * Math.PI) * 0.06);
      const orbRadius = Math.max(width, height) * 0.45;
      const glow = ctx.createRadialGradient(orbX, orbY, 0, orbX, orbY, orbRadius);
      glow.addColorStop(0, `${cBright}aa`);
      glow.addColorStop(0.32, `${preset.accentFrom}44`);
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Flowing aurora / cloud ribbons
      for (let layer = 0; layer < 3; layer += 1) {
        ctx.beginPath();
        const baseY = height * (0.28 + layer * 0.14);
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 28) {
          const wave =
            Math.sin((x / width) * 5 + t * Math.PI * (1.2 + layer * 0.4) + layer) *
              height *
              0.045 +
            Math.cos((x / width) * 2.5 - t * 3 + layer * 2) * height * 0.025;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        const ribbonGrad = ctx.createLinearGradient(0, baseY - 40, width, baseY + 120);
        ribbonGrad.addColorStop(0, `${preset.accentFrom}${layer === 0 ? "22" : "18"}`);
        ribbonGrad.addColorStop(0.5, `${preset.accentTo}${layer === 1 ? "26" : "14"}`);
        ribbonGrad.addColorStop(1, `${cDark}00`);
        ctx.fillStyle = ribbonGrad;
        ctx.fill();
      }

      if (sceneKind === "mountain") {
        // Layered parallax mountain ranges
        for (let layer = 0; layer < 3; layer += 1) {
          const shift = (smoothT - 0.5) * (layer + 1) * 44;
          ctx.beginPath();
          ctx.moveTo(0, height);
          const step = width / (ridgeHeights.length - 1);
          for (let i = 0; i < ridgeHeights.length; i += 1) {
            const x = i * step + shift * 0.35;
            const y =
              height *
              (ridgeHeights[i] +
                layer * 0.095 -
                (layer === 0 ? 0.04 : 0) +
                Math.sin(i * 1.1 + layer) * 0.02);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(width + 100, height);
          ctx.lineTo(-100, height);
          ctx.closePath();
          ctx.fillStyle =
            layer === 0
              ? `${cMid}cc`
              : layer === 1
                ? "#11131e"
                : "#06070c";
          ctx.fill();
        }
      } else if (sceneKind === "neon-rain") {
        // Cyberpunk skyline silhouettes + lit vertical strips
        const pan = (smoothT - 0.5) * 40;
        buildings.forEach((b, idx) => {
          const bx = ((b.x * width + pan * (idx % 2 === 0 ? 0.5 : 1)) % (width + 100)) - 50;
          const bw = b.w * width;
          const bh = b.h * height;
          const by = height - bh;
          ctx.fillStyle = "#070811";
          ctx.fillRect(bx, by, bw, bh);
          ctx.strokeStyle = `${b.tint}55`;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, bw, bh);
          // Subtle neon vertical strip
          ctx.fillStyle = `${b.tint}44`;
          ctx.fillRect(bx + bw * 0.18, by + 16, 2, bh * 0.5);
        });
        // Wet floor reflection gradient
        const floor = ctx.createLinearGradient(0, height * 0.78, 0, height);
        floor.addColorStop(0, "transparent");
        floor.addColorStop(1, `${preset.accentTo}2a`);
        ctx.fillStyle = floor;
        ctx.fillRect(0, height * 0.78, width, height * 0.22);
      } else if (sceneKind === "ocean") {
        // Underwater sun shafts + gentle wave contours
        for (let r = 0; r < 5; r += 1) {
          const rx = width * (0.15 + r * 0.18) + Math.sin(t * 2 + r) * 24;
          ctx.beginPath();
          ctx.moveTo(rx - 18, 0);
          ctx.lineTo(rx + 28, 0);
          ctx.lineTo(rx + 95, height);
          ctx.lineTo(rx - 70, height);
          ctx.closePath();
          const rayGrad = ctx.createLinearGradient(rx, 0, rx, height * 0.9);
          rayGrad.addColorStop(0, `${cBright}2e`);
          rayGrad.addColorStop(1, "transparent");
          ctx.fillStyle = rayGrad;
          ctx.fill();
        }
      } else if (sceneKind === "cosmos") {
        // Subtle orbital ring
        ctx.save();
        ctx.translate(width * 0.5, height * 0.45);
        ctx.rotate(-0.22 + smoothT * 0.16);
        ctx.strokeStyle = `${cBright}55`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, width * 0.34, height * 0.08, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Atmospheric particles / neon rain streaks
    particles.forEach((p) => {
      const px = ((p.x + p.drift * t + 1) % 1) * width;
      const py = ((p.y + (sceneKind === "neon-rain" ? p.speed * 4.5 : -p.speed) * t + 2) % 1) * height;
      const color = p.hueShift > 0.5 ? preset.accentTo : preset.accentFrom;

      if (sceneKind === "neon-rain" && !refImage) {
        ctx.strokeStyle = `${color}${Math.round(p.alpha * 180)
          .toString(16)
          .padStart(2, "0")}`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 3, py + 18 + p.size * 6);
        ctx.stroke();
      } else {
        ctx.fillStyle = color;
        ctx.globalAlpha = p.alpha * (0.65 + 0.35 * Math.sin(t * 10 + p.x * 20));
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;

    // Cinematic vignette
    const vignette = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.25,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vignette.addColorStop(0, "transparent");
    vignette.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    // Subtle cinematic framing bars for 16:9
    if (aspectRatio === "16:9") {
      const barH = Math.round(height * 0.04);
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
    }

    ctx.restore();
  };

  // Capture initial frame thumbnail
  drawFrame(0.35);
  thumbnailDataUrl = canvas.toDataURL("image/jpeg", 0.78);
  drawFrame(0);

  return await new Promise<DemoRenderResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const cleanup = () => {
      cancelAnimationFrame(rafId);
      stream.getTracks().forEach((track) => track.stop());
      signal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        if (recorder.state !== "inactive") recorder.stop();
      } catch {
        // ignore stop errors
      }
      cleanup();
      reject(new DOMException("Cancelled.", "AbortError"));
    };

    signal?.addEventListener("abort", onAbort);

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error("MediaRecorder encountered an error while encoding video."));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      const finalMime = mimeType || recorder.mimeType || "video/webm";
      const blob = new Blob(chunks, { type: finalMime });
      cleanup();
      if (blob.size === 0) {
        reject(new Error("Could not create video output. Please try again."));
        return;
      }
      onProgress?.(100, "Video ready.");
      resolve({
        blob,
        mimeType: finalMime,
        thumbnailDataUrl,
      });
    };

    recorder.start(250);

    const step = (now: number) => {
      if (settled) return;
      const elapsed = now - startedAt;
      const progress = Math.min(1, elapsed / totalMs);
      drawFrame(progress);
      const pct = Math.min(96, Math.round(15 + progress * 80));
      const stage =
        progress < 0.35
          ? "Preparing your scene…"
          : progress < 0.75
            ? "Creating smooth motion…"
            : "Finishing your video…";
      onProgress?.(pct, stage);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        setTimeout(() => {
          if (!settled && recorder.state !== "inactive") {
            recorder.stop();
          }
        }, 120);
      }
    };

    rafId = requestAnimationFrame(step);
  });
}
