import { NextRequest, NextResponse } from "next/server";
import { createShareLink, getFileById, revokeShareLink } from "@/lib/db";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const existing = getFileById(id);
    if (!existing) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    if (existing.trashedAt) {
      return NextResponse.json(
        { error: "Cannot share a trashed file" },
        { status: 400 }
      );
    }

    let expiresInDays: number | null = null;
    try {
      const body = (await request.json()) as { expiresInDays?: number | null };
      if (typeof body.expiresInDays === "number" && body.expiresInDays > 0) {
        expiresInDays = body.expiresInDays;
      }
    } catch {
      // Optional body
    }

    const updated = createShareLink(id, expiresInDays);
    return NextResponse.json({ file: updated });
  } catch (error) {
    console.error("POST /api/files/[id]/share error:", error);
    return NextResponse.json(
      { error: "Failed to create share link" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const updated = revokeShareLink(id);
    if (!updated) {
      return NextResponse.json({ error: "File not found" }, { status: 404 });
    }
    return NextResponse.json({ file: updated });
  } catch (error) {
    console.error("DELETE /api/files/[id]/share error:", error);
    return NextResponse.json(
      { error: "Failed to revoke share link" },
      { status: 500 }
    );
  }
}
