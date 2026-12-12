"use client";

import { useEffect, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { formatBytes, getFileCategory } from "@/lib/format";
import type { FileItem } from "@/lib/types";
import { FileIcon } from "./FileIcon";

interface FilePreviewModalProps {
  file: Pick<FileItem, "id" | "name" | "size" | "mimeType">;
  contentUrl: string;
  downloadUrl: string;
  onClose: () => void;
  onShare?: () => void;
}

export function FilePreviewModal({
  file,
  contentUrl,
  downloadUrl,
  onClose,
  onShare,
}: FilePreviewModalProps) {
  const category = getFileCategory(file.mimeType, file.name);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textError, setTextError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (category !== "text") return;
    let cancelled = false;

    fetch(contentUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load file preview");
        return res.text();
      })
      .then((txt) => {
        if (!cancelled) {
          setTextContent(txt.slice(0, 200_000));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTextError(err instanceof Error ? err.message : "Preview unavailable");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [category, contentUrl]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <FileIcon mimeType={file.mimeType} fileName={file.name} className="h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold text-slate-900">
                {file.name}
              </h3>
              <p className="text-xs text-slate-500">
                {formatBytes(file.size)} · {file.mimeType}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onShare && (
              <button
                type="button"
                onClick={onShare}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>
            )}
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-50 p-5">
          {category === "image" && (
            <div className="flex min-h-[300px] items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={contentUrl}
                alt={file.name}
                className="max-h-[70vh] max-w-full rounded-lg object-contain shadow-sm"
              />
            </div>
          )}

          {category === "pdf" && (
            <iframe
              src={contentUrl}
              title={file.name}
              className="h-[70vh] w-full rounded-lg border border-slate-200 bg-white"
            />
          )}

          {category === "video" && (
            <div className="flex items-center justify-center">
              <video
                src={contentUrl}
                controls
                className="max-h-[70vh] w-full rounded-lg bg-black"
              />
            </div>
          )}

          {category === "audio" && (
            <div className="flex min-h-[180px] items-center justify-center">
              <audio src={contentUrl} controls className="w-full max-w-md" />
            </div>
          )}

          {category === "text" && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              {textError ? (
                <p className="text-sm text-rose-600">{textError}</p>
              ) : textContent === null ? (
                <p className="text-sm text-slate-500">Loading preview...</p>
              ) : (
                <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800">
                  {textContent}
                </pre>
              )}
            </div>
          )}

          {(category === "archive" || category === "other") && (
            <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-center">
              <FileIcon mimeType={file.mimeType} fileName={file.name} className="h-12 w-12" />
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Preview isn&apos;t available for this file type
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Download the file to open it on your device.
                </p>
              </div>
              <a
                href={downloadUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <Download className="h-3.5 w-3.5" />
                Download {file.name}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
