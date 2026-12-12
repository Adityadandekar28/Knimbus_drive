import { NextRequest, NextResponse } from "next/server";
import { createFolder, getFolderById } from "@/lib/db";
import { sanitizeFileName } from "@/lib/format";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      name?: string;
      parentId?: string | null;
    };

    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    if (!rawName) {
      return NextResponse.json(
        { error: "Folder name is required" },
        { status: 400 }
      );
    }

    const parentId =
      typeof body.parentId === "string" && body.parentId.trim().length > 0
        ? body.parentId.trim()
        : null;

    if (parentId && !getFolderById(parentId)) {
      return NextResponse.json(
        { error: "Parent folder not found" },
        { status: 404 }
      );
    }

    const folder = createFolder(sanitizeFileName(rawName), parentId);
    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    console.error("POST /api/folders error:", error);
    return NextResponse.json(
      { error: "Failed to create folder" },
      { status: 500 }
    );
  }
}
