import { NextRequest, NextResponse } from "next/server";
import { getFileByShareToken } from "@/lib/db";
import { buildFileContentResponse } from "@/lib/file-response";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const { token } = await context.params;
    const file = getFileByShareToken(token);
    if (!file) {
      return NextResponse.json(
        { error: "Shared link is invalid or has expired" },
        { status: 404 }
      );
    }

    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";
    return buildFileContentResponse(file, download);
  } catch (error) {
    console.error("GET /api/share/[token]/content error:", error);
    return NextResponse.json(
      { error: "Failed to read shared file" },
      { status: 500 }
    );
  }
}
