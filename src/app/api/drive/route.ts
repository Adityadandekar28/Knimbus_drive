import { NextRequest, NextResponse } from "next/server";
import { listDrive, type DriveView } from "@/lib/db";
import { ensureInitialSeed } from "@/lib/seed";

const VALID_VIEWS = new Set<DriveView>(["drive", "starred", "shared", "trash"]);

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawView = searchParams.get("view") ?? "drive";
  const view: DriveView = VALID_VIEWS.has(rawView as DriveView)
    ? (rawView as DriveView)
    : "drive";
  const folderId = searchParams.get("folderId") || null;
  const query = searchParams.get("q") || "";

  try {
    await ensureInitialSeed();
    const data = listDrive({ folderId, view, query });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/drive error:", error);
    return NextResponse.json(
      { error: "Failed to load drive contents" },
      { status: 500 }
    );
  }
}
