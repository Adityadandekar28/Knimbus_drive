"use client";

import { useState } from "react";
import { Check, Copy, Link2, Trash2, X } from "lucide-react";
import type { FileItem } from "@/lib/types";

interface ShareModalProps {
  file: FileItem;
  onClose: () => void;
  onUpdated: (updated: FileItem) => void;
  onNotify: (message: string) => void;
}

export function ShareModal({
  file,
  onClose,
  onUpdated,
  onNotify,
}: ShareModalProps) {
  const [expiresInDays, setExpiresInDays] = useState<string>("never");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const shareUrl =
    file.shareToken && typeof window !== "undefined"
      ? `${window.location.origin}/share/${file.shareToken}`
      : "";

  async function handleGenerateLink() {
    setBusy(true);
    try {
      const days = expiresInDays === "never" ? null : Number(expiresInDays);
      const res = await fetch(`/api/files/${file.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expiresInDays: days }),
      });
      const data = (await res.json()) as { file?: FileItem; error?: string };
      if (!res.ok || !data.file) {
        throw new Error(data.error || "Failed to generate link");
      }
      onUpdated(data.file);
      onNotify("Share link ready");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to generate link");
    } finally {
      setBusy(false);
    }
  }

  async function handleRevokeLink() {
    setBusy(true);
    try {
      const res = await fetch(`/api/files/${file.id}/share`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { file?: FileItem; error?: string };
      if (!res.ok || !data.file) {
        throw new Error(data.error || "Failed to revoke link");
      }
      onUpdated(data.file);
      onNotify("Share link revoked");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to revoke link");
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    onNotify("Copied share link to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-900">Share file</h3>
            <p className="mt-0.5 truncate text-xs text-slate-500">{file.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {file.shareToken ? (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-700">Public link</p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  {file.shareExpiresAt
                    ? `Expires on ${new Date(file.shareExpiresAt).toLocaleDateString()}`
                    : "Anyone with this link can view and download this file."}
                </p>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRevokeLink}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Revoke link
                </button>
                <a
                  href={`/share/${file.shareToken}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Open link ↗
                </a>
              </div>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="share-expiry"
                  className="block text-xs font-medium text-slate-700"
                >
                  Link expiration
                </label>
                <select
                  id="share-expiry"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
                >
                  <option value="never">Never expires</option>
                  <option value="1">Expires in 1 day</option>
                  <option value="7">Expires in 7 days</option>
                  <option value="30">Expires in 30 days</option>
                </select>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGenerateLink}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Link2 className="h-4 w-4" />
                {busy ? "Generating..." : "Create public share link"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
