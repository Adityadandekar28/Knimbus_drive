import { NextRequest, NextResponse } from "next/server";
import { getFileById } from "@/lib/db";
import { buildFileContentResponse } from "@/lib/file-response";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const file = getFileById(id);
    if (!file) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";
    return buildFileContentResponse(file, download);
  } catch (error) {
    console.error("GET /api/files/[id]/content error:", error);
    return NextResponse.json({ error: "Failed to read file" }, { status: 500 });
  }
}
