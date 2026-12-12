import { NextResponse } from "next/server";
import type { FileItem } from "./types";
import { getStorageProvider } from "./storage";

const INLINE_UNSAFE_MIME_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
  "image/svg+xml",
]);

/**
 * Reads a file from its storage provider and builds a safe HTTP response for
 * inline preview or attachment download.
 */
export async function buildFileContentResponse(
  file: FileItem,
  download: boolean
): Promise<NextResponse> {
  const provider = getStorageProvider(file.storageProvider);
  const exists = await provider.exists(file.storageKey);
  if (!exists) {
    return NextResponse.json(
      { error: "File binary missing from storage" },
      { status: 404 }
    );
  }

  const buffer = await provider.readFile(file.storageKey);
  const safeContentType =
    !download && INLINE_UNSAFE_MIME_TYPES.has(file.mimeType.toLowerCase())
      ? "text/plain; charset=utf-8"
      : file.mimeType || "application/octet-stream";

  const encodedName = encodeURIComponent(file.name);
  const disposition = download ? "attachment" : "inline";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": safeContentType,
      "Content-Length": String(buffer.byteLength),
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodedName}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
