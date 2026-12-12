export function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
}

export type FileCategory =
  | "image"
  | "pdf"
  | "video"
  | "audio"
  | "text"
  | "archive"
  | "other";

const TEXT_EXTENSIONS = new Set([
  ".txt",
  ".md",
  ".json",
  ".csv",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".css",
  ".html",
  ".xml",
  ".yml",
  ".yaml",
  ".py",
  ".sql",
  ".env",
  ".log",
]);

const ARCHIVE_EXTENSIONS = new Set([".zip", ".tar", ".gz", ".rar", ".7z"]);

export function getFileCategory(mimeType: string, fileName: string): FileCategory {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = fileName.toLowerCase();
  const dotIdx = lowerName.lastIndexOf(".");
  const ext = dotIdx >= 0 ? lowerName.slice(dotIdx) : "";

  if (lowerMime.startsWith("image/")) return "image";
  if (lowerMime === "application/pdf" || ext === ".pdf") return "pdf";
  if (lowerMime.startsWith("video/")) return "video";
  if (lowerMime.startsWith("audio/")) return "audio";
  if (
    lowerMime.startsWith("text/") ||
    lowerMime === "application/json" ||
    lowerMime === "application/xml" ||
    TEXT_EXTENSIONS.has(ext)
  ) {
    return "text";
  }
  if (ARCHIVE_EXTENSIONS.has(ext) || lowerMime.includes("zip")) return "archive";
  return "other";
}

export function isPreviewable(mimeType: string, fileName: string): boolean {
  const cat = getFileCategory(mimeType, fileName);
  return cat === "image" || cat === "pdf" || cat === "text" || cat === "video" || cat === "audio";
}

export function sanitizeFileName(name: string): string {
  const trimmed = name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_");
  return trimmed.slice(0, 200) || "untitled";
}
