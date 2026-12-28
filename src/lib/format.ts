export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function triggerVideoDownload(
  videoUrl: string,
  fileBaseName: string,
  mimeType?: string
): void {
  const ext = mimeType?.includes("mp4") ? "mp4" : "webm";
  const safeBase = fileBaseName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const a = document.createElement("a");
  a.href = videoUrl;
  a.download = `${safeBase || "kinetix-video"}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function fileToBase64(file: File): Promise<{
  base64: string;
  dataUrl: string;
  width: number;
  height: number;
}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? "");
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx < 0) {
        reject(new Error("Invalid image encoding."));
        return;
      }
      const base64 = dataUrl.slice(commaIdx + 1);
      const img = new Image();
      img.onload = () =>
        resolve({
          base64,
          dataUrl,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      img.onerror = () =>
        reject(new Error("Selected file is not a valid readable image."));
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
