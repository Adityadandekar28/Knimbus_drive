"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Cloud, Download, Lock } from "lucide-react";
import { formatBytes, getFileCategory } from "@/lib/format";
import { FileIcon } from "./FileIcon";

interface SharedFileMeta {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  shareToken: string;
  shareExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function SharedFileView() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [file, setFile] = useState<SharedFileMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    fetch(`/api/share/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as {
          file?: SharedFileMeta;
          error?: string;
        };
        if (!res.ok || !json.file) {
          throw new Error(json.error || "Shared link not found");
        }
        if (!cancelled) setFile(json.file);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load shared file");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!file || !token) return;
    if (getFileCategory(file.mimeType, file.name) !== "text") return;

    let cancelled = false;
    fetch(`/api/share/${encodeURIComponent(token)}/content`)
      .then((res) => (res.ok ? res.text() : Promise.reject()))
      .then((txt) => {
        if (!cancelled) setTextPreview(txt.slice(0, 200_000));
      })
      .catch(() => {
        if (!cancelled) setTextPreview(null);
      });

    return () => {
      cancelled = true;
    };
  }, [file, token]);

  const contentUrl = token ? `/api/share/${encodeURIComponent(token)}/content` : "";
  const downloadUrl = `${contentUrl}?download=1`;
  const category = file ? getFileCategory(file.mimeType, file.name) : "other";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600 text-white">
              <Cloud className="h-4 w-4" />
            </div>
            <span className="text-sm font-bold text-slate-900">NimbusDrive</span>
          </Link>

          <Link
            href="/"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Open My Drive
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        {error ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-semibold text-slate-900">
              Link unavailable
            </h1>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <Link
              href="/"
              className="mt-5 inline-flex rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Go to NimbusDrive
            </Link>
          </div>
        ) : !file ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <FileIcon
                  mimeType={file.mimeType}
                  fileName={file.name}
                  className="h-6 w-6 shrink-0"
                />
                <div className="min-w-0">
                  <h1 className="truncate text-base font-semibold text-slate-900">
                    {file.name}
                  </h1>
                  <p className="text-xs text-slate-500">
                    {formatBytes(file.size)} · {file.mimeType}
                    {file.shareExpiresAt
                      ? ` · Expires ${new Date(file.shareExpiresAt).toLocaleDateString()}`
                      : ""}
                  </p>
                </div>
              </div>

              <a
                href={downloadUrl}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Download className="h-4 w-4" />
                Download File
              </a>
            </div>

            <div className="bg-slate-50 p-6">
              {category === "image" && (
                <div className="flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={contentUrl}
                    alt={file.name}
                    className="max-h-[70vh] rounded-lg object-contain shadow-sm"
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
                <video
                  src={contentUrl}
                  controls
                  className="max-h-[70vh] w-full rounded-lg bg-black"
                />
              )}

              {category === "audio" && (
                <div className="flex justify-center py-8">
                  <audio src={contentUrl} controls className="w-full max-w-md" />
                </div>
              )}

              {category === "text" && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <pre className="overflow-x-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800">
                    {textPreview ?? "Loading preview..."}
                  </pre>
                </div>
              )}

              {(category === "archive" || category === "other") && (
                <div className="py-12 text-center">
                  <p className="text-sm text-slate-600">
                    Click Download File above to save this file to your device.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
