import { NextRequest, NextResponse } from "next/server";
import {
  deleteFileRecord,
  getFileById,
  getFolderById,
  updateFile,
} from "@/lib/db";
import { sanitizeFileName } from "@/lib/format";
import { getStorageProvider } from "@/lib/storage";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const existing = getFileById(id);
    if (!existing) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      name?: string;
      folderId?: string | null;
      starred?: boolean;
      trashed?: boolean;
    };

    const patch: {
      name?: string;
      folderId?: string | null;
      starred?: boolean;
      trashedAt?: string | null;
    } = {};

    if (typeof body.name === "string") {
      patch.name = sanitizeFileName(body.name);
    }
    if (body.folderId !== undefined) {
      if (body.folderId !== null && !getFolderById(body.folderId)) {
        return NextResponse.json(
          { error: "Target folder not found" },
          { status: 404 }
        );
      }
      patch.folderId = body.folderId;
    }
    if (typeof body.starred === "boolean") {
      patch.starred = body.starred;
    }
    if (typeof body.trashed === "boolean") {
      patch.trashedAt = body.trashed ? new Date().toISOString() : null;
    }

    const updated = updateFile(id, patch);
    return NextResponse.json({ file: updated });
  } catch (error) {
    console.error("PATCH /api/files/[id] error:", error);
    return NextResponse.json({ error: "Failed to update file" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const existing = getFileById(id);
    if (!existing) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const permanent = searchParams.get("permanent") === "true" || existing.trashedAt !== null;

    if (permanent) {
      const provider = getStorageProvider(existing.storageProvider);
      await provider.deleteFile(existing.storageKey);
      deleteFileRecord(id);
      return NextResponse.json({ deleted: true, permanent: true });
    }

    const trashed = updateFile(id, { trashedAt: new Date().toISOString() });
    return NextResponse.json({ file: trashed, permanent: false });
  } catch (error) {
    console.error("DELETE /api/files/[id] error:", error);
    return NextResponse.json({ error: "Failed to delete file" }, { status: 500 });
  }
}
