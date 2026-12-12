import { NextResponse } from "next/server";
import { deleteFileRecord, getStorageStats, listTrashedFiles } from "@/lib/db";
import { getStorageProvider } from "@/lib/storage";

export async function DELETE() {
  try {
    const trashed = listTrashedFiles();
    for (const file of trashed) {
      const provider = getStorageProvider(file.storageProvider);
      await provider.deleteFile(file.storageKey);
      deleteFileRecord(file.id);
    }
    return NextResponse.json({
      deletedCount: trashed.length,
      stats: getStorageStats(),
    });
  } catch (error) {
    console.error("DELETE /api/trash error:", error);
    return NextResponse.json(
      { error: "Failed to empty trash" },
      { status: 500 }
    );
  }
}
