import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  createFileRecord,
  getFolderById,
  getStorageStats,
} from "@/lib/db";
import { sanitizeFileName } from "@/lib/format";
import { getStorageProvider } from "@/lib/storage";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const folderIdRaw = formData.get("folderId");
    const folderId =
      typeof folderIdRaw === "string" && folderIdRaw.trim().length > 0
        ? folderIdRaw.trim()
        : null;

    if (folderId && !getFolderById(folderId)) {
      return NextResponse.json(
        { error: "Target folder not found" },
        { status: 404 }
      );
    }

    const entries = formData.getAll("files").filter((v): v is File => v instanceof File);
    if (entries.length === 0) {
      return NextResponse.json(
        { error: "No files provided" },
        { status: 400 }
      );
    }

    const incomingBytes = entries.reduce((sum, f) => sum + f.size, 0);
    const stats = getStorageStats();
    if (stats.totalBytes + incomingBytes > stats.quotaBytes) {
      return NextResponse.json(
        { error: "Storage quota exceeded" },
        { status: 413 }
      );
    }

    const provider = getStorageProvider();
    const created = [];

    for (const file of entries) {
      const safeName = sanitizeFileName(file.name);
      const storageKey = `${crypto.randomUUID()}-${safeName}`;
      const mimeType = file.type || "application/octet-stream";
      const buffer = Buffer.from(await file.arrayBuffer());

      await provider.saveFile(storageKey, buffer, mimeType);

      const record = createFileRecord({
        name: safeName,
        size: buffer.byteLength,
        mimeType,
        storageKey,
        storageProvider: provider.kind,
        folderId,
      });
      created.push(record);
    }

    return NextResponse.json({ files: created, stats: getStorageStats() }, { status: 201 });
  } catch (error) {
    console.error("POST /api/files/upload error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 500 }
    );
  }
}
