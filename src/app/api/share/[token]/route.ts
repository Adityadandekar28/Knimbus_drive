import { NextRequest, NextResponse } from "next/server";
import { getFileByShareToken } from "@/lib/db";

interface RouteContext {
  params: Promise<{ token: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { token } = await context.params;
    const file = getFileByShareToken(token);
    if (!file) {
      return NextResponse.json(
        { error: "Shared link is invalid or has expired" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      file: {
        id: file.id,
        name: file.name,
        size: file.size,
        mimeType: file.mimeType,
        shareToken: file.shareToken,
        shareExpiresAt: file.shareExpiresAt,
        createdAt: file.createdAt,
        updatedAt: file.updatedAt,
      },
    });
  } catch (error) {
    console.error("GET /api/share/[token] error:", error);
    return NextResponse.json(
      { error: "Failed to load shared file" },
      { status: 500 }
    );
  }
}
