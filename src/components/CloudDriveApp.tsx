"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronRight,
  Cloud,
  Download,
  Eye,
  Folder,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List,
  Menu,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type { DriveView } from "@/lib/db";
import { formatBytes, formatRelativeDate } from "@/lib/format";
import type {
  DriveListingResponse,
  FileItem,
  FolderItem,
} from "@/lib/types";
import { FileIcon } from "./FileIcon";
import { FilePreviewModal } from "./FilePreviewModal";
import { NamePromptModal } from "./NamePromptModal";
import { ShareModal } from "./ShareModal";

type PromptState =
  | { kind: "new-folder" }
  | { kind: "rename-folder"; folder: FolderItem }
  | { kind: "rename-file"; file: FileItem }
  | null;

const VIEW_LABELS: Record<DriveView, string> = {
  drive: "My Drive",
  starred: "Starred",
  shared: "Shared Links",
  trash: "Trash",
};

export function CloudDriveApp() {
  const [view, setView] = useState<DriveView>("drive");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [layoutMode, setLayoutMode] = useState<"grid" | "list">("grid");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [data, setData] = useState<DriveListingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [shareFile, setShareFile] = useState<FileItem | null>(null);
  const [prompt, setPrompt] = useState<PromptState>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchDrive = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("view", view);
      if (folderId && view === "drive") params.set("folderId", folderId);
      if (searchQuery.trim()) params.set("q", searchQuery.trim());

      const res = await fetch(`/api/drive?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed to load drive");
      const json = (await res.json()) as DriveListingResponse;
      setData(json);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to load drive");
    } finally {
      setLoading(false);
    }
  }, [view, folderId, searchQuery, notify]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchDrive();
    }, searchQuery ? 180 : 0);
    return () => clearTimeout(timer);
  }, [fetchDrive, searchQuery]);

  async function uploadFiles(fileList: FileList | File[]) {
    const items = Array.from(fileList);
    if (items.length === 0) return;

    setUploading(true);
    try {
      const formData = new FormData();
      if (folderId && view === "drive") {
        formData.append("folderId", folderId);
      }
      for (const f of items) {
        formData.append("files", f);
      }

      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { error?: string; files?: FileItem[] };
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }

      notify(
        `Uploaded ${items.length} ${items.length === 1 ? "file" : "files"}`
      );
      if (view !== "drive") {
        setView("drive");
      }
      await fetchDrive();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleCreateFolder(name: string) {
    const res = await fetch("/api/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parentId: folderId }),
    });
    const json = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(json.error || "Could not create folder");
      return;
    }
    notify(`Created folder "${name}"`);
    await fetchDrive();
  }

  async function handleRenameFolder(id: string, name: string) {
    const res = await fetch(`/api/folders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      notify("Failed to rename folder");
      return;
    }
    notify("Folder renamed");
    await fetchDrive();
  }

  async function handleDeleteFolder(folder: FolderItem) {
    const res = await fetch(`/api/folders/${folder.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      notify("Failed to delete folder");
      return;
    }
    notify(`Deleted folder "${folder.name}"`);
    await fetchDrive();
  }

  async function handleToggleStar(file: FileItem) {
    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ starred: !file.starred }),
    });
    if (!res.ok) {
      notify("Failed to update star");
      return;
    }
    await fetchDrive();
  }

  async function handleRenameFile(id: string, name: string) {
    const res = await fetch(`/api/files/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      notify("Failed to rename file");
      return;
    }
    notify("File renamed");
    await fetchDrive();
  }

  async function handleTrashOrDelete(file: FileItem, permanent = false) {
    const res = await fetch(
      `/api/files/${file.id}${permanent ? "?permanent=true" : ""}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      notify("Failed to delete file");
      return;
    }
    notify(
      permanent || file.trashedAt ? "Deleted permanently" : "Moved to Trash"
    );
    await fetchDrive();
  }

  async function handleRestoreFile(file: FileItem) {
    const res = await fetch(`/api/files/${file.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: false }),
    });
    if (!res.ok) {
      notify("Failed to restore file");
      return;
    }
    notify(`Restored "${file.name}"`);
    await fetchDrive();
  }

  async function handleEmptyTrash() {
    const res = await fetch("/api/trash", { method: "DELETE" });
    if (!res.ok) {
      notify("Failed to empty trash");
      return;
    }
    notify("Trash emptied");
    await fetchDrive();
  }

  function handleDragEnter(e: React.DragEvent) {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer.types.includes("Files")) {
      setIsDragging(true);
    }
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void uploadFiles(e.dataTransfer.files);
    }
  }

  const stats = data?.stats;
  const quotaPct = stats
    ? Math.min(100, Math.round((stats.totalBytes / stats.quotaBytes) * 100))
    : 0;
  const folders = data?.folders ?? [];
  const files = data?.files ?? [];
  const breadcrumbs = data?.breadcrumbs ?? [];
  const isEmpty = !loading && folders.length === 0 && files.length === 0;

  return (
    <div
      className="relative flex min-h-screen bg-slate-50 text-slate-900"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag-and-drop overlay */}
      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-blue-600/10 backdrop-blur-[2px]">
          <div className="rounded-2xl border-2 border-dashed border-blue-600 bg-white px-8 py-6 text-center shadow-xl">
            <Upload className="mx-auto h-8 w-8 text-blue-600" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              Drop files to upload to NimbusDrive
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Files will be saved in the current folder
            </p>
          </div>
        </div>
      )}

      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-bold tracking-tight text-slate-900">
                NimbusDrive
              </span>
              <span className="block text-[11px] text-slate-500">
                Cloud Storage
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 p-4">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) {
                void uploadFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
          >
            <Upload className="h-4 w-4" />
            {uploading ? "Uploading..." : "Upload Files"}
          </button>

          {view === "drive" && (
            <button
              type="button"
              onClick={() => setPrompt({ kind: "new-folder" })}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <FolderPlus className="h-4 w-4 text-slate-500" />
              New Folder
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-1 px-3">
          {(
            [
              { id: "drive", label: "My Drive", icon: HardDrive },
              { id: "starred", label: "Starred", icon: Star },
              {
                id: "shared",
                label: "Shared Links",
                icon: Share2,
                count: stats?.sharedCount,
              },
              {
                id: "trash",
                label: "Trash",
                icon: Trash2,
                count: stats?.trashedCount,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setView(item.id);
                  if (item.id !== "drive") setFolderId(null);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {"count" in item && item.count ? (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Storage meter */}
        <div className="m-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700">Storage</span>
            <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500 ring-1 ring-slate-200">
              {stats?.provider === "supabase" ? "Supabase" : "Local"}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${Math.max(quotaPct, stats?.totalBytes ? 3 : 0)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {stats
              ? `${formatBytes(stats.totalBytes)} of ${formatBytes(stats.quotaBytes)} used`
              : "Loading usage..."}
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files and folders..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {view === "trash" && files.length > 0 && (
              <button
                type="button"
                onClick={handleEmptyTrash}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Empty Trash
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchDrive()}
              title="Refresh"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>

            <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode("grid")}
                title="Grid view"
                className={`rounded-md p-1.5 ${
                  layoutMode === "grid"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("list")}
                title="List view"
                className={`rounded-md p-1.5 ${
                  layoutMode === "list"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Workspace body */}
        <main className="flex-1 p-4 sm:p-6">
          {/* Breadcrumbs & view title */}
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-sm">
              <button
                type="button"
                onClick={() => setFolderId(null)}
                className={`font-semibold ${
                  breadcrumbs.length > 0
                    ? "text-slate-500 hover:text-slate-900"
                    : "text-slate-900"
                }`}
              >
                {searchQuery.trim()
                  ? `Search results in ${VIEW_LABELS[view]}`
                  : VIEW_LABELS[view]}
              </button>

              {breadcrumbs.map((crumb, idx) => (
                <span key={crumb.id} className="flex items-center gap-1.5">
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => setFolderId(crumb.id)}
                    className={
                      idx === breadcrumbs.length - 1
                        ? "font-semibold text-slate-900"
                        : "font-medium text-slate-500 hover:text-slate-900"
                    }
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </div>

            {stats && (
              <span className="text-xs text-slate-500">
                {stats.fileCount} files · {stats.folderCount} folders
              </span>
            )}
          </div>

          {loading && !data ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : isEmpty ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                <Cloud className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                {searchQuery
                  ? "No matching files or folders"
                  : view === "trash"
                    ? "Trash is empty"
                    : view === "starred"
                      ? "No starred files yet"
                      : view === "shared"
                        ? "No shared links yet"
                        : "This folder is empty"}
              </h2>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                {view === "drive" && !searchQuery
                  ? "Drag and drop files anywhere here, or click Upload Files to get started."
                  : "Items matching this view will appear here."}
              </p>
              {view === "drive" && !searchQuery && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload your first file
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {/* Folders section */}
              {folders.length > 0 && (
                <section>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Folders ({folders.length})
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                    {folders.map((folder) => (
                      <div
                        key={folder.id}
                        className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-2xs transition hover:border-blue-300 hover:shadow-sm"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setView("drive");
                            setSearchQuery("");
                            setFolderId(folder.id);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <Folder className="h-5 w-5 shrink-0 fill-amber-100 text-amber-500" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-800">
                              {folder.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {formatRelativeDate(folder.updatedAt)}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() =>
                              setPrompt({ kind: "rename-folder", folder })
                            }
                            title="Rename folder"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteFolder(folder)}
                            title="Delete folder"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Files section */}
              {files.length > 0 && (
                <section>
                  <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Files ({files.length})
                  </h2>

                  {layoutMode === "grid" ? (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                      {files.map((file) => (
                        <div
                          key={file.id}
                          className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:border-blue-300 hover:shadow-md"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setPreviewFile(file)}
                                className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200/80 transition group-hover:bg-blue-50/50"
                              >
                                <FileIcon
                                  mimeType={file.mimeType}
                                  fileName={file.name}
                                  className="h-5 w-5"
                                />
                              </button>

                              <div className="flex items-center gap-1">
                                {file.shareToken && !file.trashedAt && (
                                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                    Shared
                                  </span>
                                )}
                                {!file.trashedAt && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleStar(file)}
                                    title={file.starred ? "Unstar" : "Star"}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                                  >
                                    <Star
                                      className={`h-4 w-4 ${
                                        file.starred
                                          ? "fill-amber-400 text-amber-400"
                                          : ""
                                      }`}
                                    />
                                  </button>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => setPreviewFile(file)}
                              className="mt-3 block w-full text-left"
                            >
                              <p
                                className="truncate text-sm font-semibold text-slate-900 hover:text-blue-600"
                                title={file.name}
                              >
                                {file.name}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {formatBytes(file.size)} ·{" "}
                                {formatRelativeDate(file.updatedAt)}
                              </p>
                            </button>
                          </div>

                          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                            {file.trashedAt ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleRestoreFile(file)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-blue-600 hover:bg-blue-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Restore
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleTrashOrDelete(file, true)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewFile(file)}
                                    title="Preview"
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setShareFile(file)}
                                    title="Share"
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                                  >
                                    <Share2 className="h-4 w-4" />
                                  </button>
                                  <a
                                    href={`/api/files/${file.id}/content?download=1`}
                                    title="Download"
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                                  >
                                    <Download className="h-4 w-4" />
                                  </a>
                                </div>

                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPrompt({ kind: "rename-file", file })
                                    }
                                    title="Rename"
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleTrashOrDelete(file, false)
                                    }
                                    title="Move to Trash"
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="px-4 py-3">Name</th>
                            <th className="hidden px-4 py-3 sm:table-cell">Size</th>
                            <th className="hidden px-4 py-3 md:table-cell">
                              Modified
                            </th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {files.map((file) => (
                            <tr key={file.id} className="hover:bg-slate-50/70">
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  onClick={() => setPreviewFile(file)}
                                  className="flex min-w-0 items-center gap-3 text-left"
                                >
                                  <FileIcon
                                    mimeType={file.mimeType}
                                    fileName={file.name}
                                    className="h-4 w-4 shrink-0"
                                  />
                                  <span className="truncate font-medium text-slate-900 hover:text-blue-600">
                                    {file.name}
                                  </span>
                                  {file.shareToken && !file.trashedAt && (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                      Shared
                                    </span>
                                  )}
                                </button>
                              </td>
                              <td className="hidden px-4 py-3 text-xs text-slate-500 sm:table-cell">
                                {formatBytes(file.size)}
                              </td>
                              <td className="hidden px-4 py-3 text-xs text-slate-500 md:table-cell">
                                {formatRelativeDate(file.updatedAt)}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="inline-flex items-center gap-1">
                                  {file.trashedAt ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleRestoreFile(file)
                                        }
                                        className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50"
                                        title="Restore"
                                      >
                                        <RotateCcw className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleTrashOrDelete(file, true)
                                        }
                                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                                        title="Delete permanently"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleToggleStar(file)}
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                                        title="Star"
                                      >
                                        <Star
                                          className={`h-4 w-4 ${
                                            file.starred
                                              ? "fill-amber-400 text-amber-400"
                                              : ""
                                          }`}
                                        />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setShareFile(file)}
                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                        title="Share"
                                      >
                                        <Share2 className="h-4 w-4" />
                                      </button>
                                      <a
                                        href={`/api/files/${file.id}/content?download=1`}
                                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                                        title="Download"
                                      >
                                        <Download className="h-4 w-4" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPrompt({ kind: "rename-file", file })
                                        }
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                                        title="Rename"
                                      >
                                        <Pencil className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleTrashOrDelete(file, false)
                                        }
                                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                        title="Trash"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Preview Modal */}
      {previewFile && (
        <FilePreviewModal
          file={previewFile}
          contentUrl={`/api/files/${previewFile.id}/content`}
          downloadUrl={`/api/files/${previewFile.id}/content?download=1`}
          onClose={() => setPreviewFile(null)}
          onShare={
            previewFile.trashedAt
              ? undefined
              : () => {
                  const target = previewFile;
                  setPreviewFile(null);
                  setShareFile(target);
                }
          }
        />
      )}

      {/* Share Modal */}
      {shareFile && (
        <ShareModal
          file={shareFile}
          onClose={() => setShareFile(null)}
          onUpdated={(updated) => {
            setShareFile(updated);
            void fetchDrive();
          }}
          onNotify={notify}
        />
      )}

      {/* Create / Rename Modal */}
      {prompt?.kind === "new-folder" && (
        <NamePromptModal
          title="New folder"
          label="Folder name"
          submitLabel="Create"
          onSubmit={handleCreateFolder}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === "rename-folder" && (
        <NamePromptModal
          title="Rename folder"
          label="Folder name"
          initialValue={prompt.folder.name}
          submitLabel="Save"
          onSubmit={(name) => handleRenameFolder(prompt.folder.id, name)}
          onClose={() => setPrompt(null)}
        />
      )}
      {prompt?.kind === "rename-file" && (
        <NamePromptModal
          title="Rename file"
          label="File name"
          initialValue={prompt.file.name}
          submitLabel="Save"
          onSubmit={(name) => handleRenameFile(prompt.file.id, name)}
          onClose={() => setPrompt(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed right-5 bottom-5 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
