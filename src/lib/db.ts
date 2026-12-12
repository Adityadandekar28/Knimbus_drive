import { mkdirSync } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  DriveListingResponse,
  FileItem,
  FolderItem,
  StorageProviderKind,
  StorageStats,
} from "./types";
import { getActiveStorageProviderKind } from "./storage";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "cloud-drive.db");
const DEFAULT_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB default quota

type GlobalWithDb = typeof globalThis & {
  __cloudDriveDb?: DatabaseSync;
};

function getQuotaBytes(): number {
  const raw = Number(process.env.MAX_STORAGE_BYTES);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_QUOTA_BYTES;
}

function getDb(): DatabaseSync {
  const g = globalThis as GlobalWithDb;
  if (g.__cloudDriveDb) {
    return g.__cloudDriveDb;
  }

  mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      size INTEGER NOT NULL,
      mime_type TEXT NOT NULL,
      storage_key TEXT NOT NULL,
      storage_provider TEXT NOT NULL DEFAULT 'local',
      folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
      starred INTEGER NOT NULL DEFAULT 0,
      share_token TEXT UNIQUE,
      share_expires_at TEXT,
      trashed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_folders_parent ON folders(parent_id);
    CREATE INDEX IF NOT EXISTS idx_files_folder ON files(folder_id);
    CREATE INDEX IF NOT EXISTS idx_files_share_token ON files(share_token);
    CREATE INDEX IF NOT EXISTS idx_files_trashed ON files(trashed_at);
  `);

  g.__cloudDriveDb = db;
  return db;
}

interface FolderRow {
  id: string;
  name: string;
  parent_id: string | null;
  created_at: string;
  updated_at: string;
}

interface FileRow {
  id: string;
  name: string;
  size: number;
  mime_type: string;
  storage_key: string;
  storage_provider: string;
  folder_id: string | null;
  starred: number;
  share_token: string | null;
  share_expires_at: string | null;
  trashed_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapFolder(row: FolderRow): FolderItem {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapFile(row: FileRow): FileItem {
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    mimeType: row.mime_type,
    storageKey: row.storage_key,
    storageProvider: row.storage_provider === "supabase" ? "supabase" : "local",
    folderId: row.folder_id,
    starred: Boolean(row.starred),
    shareToken: row.share_token,
    shareExpiresAt: row.share_expires_at,
    trashedAt: row.trashed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function claimInitialSeed(): boolean {
  const db = getDb();
  const res = db
    .prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('seeded', '1')")
    .run();
  return Number(res.changes) > 0;
}

export function resetInitialSeedClaim(): void {
  const db = getDb();
  db.prepare("DELETE FROM meta WHERE key = 'seeded'").run();
}

export function getStorageStats(): StorageStats {
  const db = getDb();
  const fileStats = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN trashed_at IS NULL THEN size ELSE 0 END), 0) AS total_bytes,
        COALESCE(SUM(CASE WHEN trashed_at IS NULL THEN 1 ELSE 0 END), 0) AS file_count,
        COALESCE(SUM(CASE WHEN trashed_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS trashed_count,
        COALESCE(SUM(CASE WHEN trashed_at IS NULL AND share_token IS NOT NULL THEN 1 ELSE 0 END), 0) AS shared_count
      FROM files`
    )
    .get() as {
    total_bytes: number;
    file_count: number;
    trashed_count: number;
    shared_count: number;
  };

  const folderStats = db
    .prepare("SELECT COUNT(*) AS folder_count FROM folders")
    .get() as { folder_count: number };

  return {
    totalBytes: Number(fileStats.total_bytes || 0),
    quotaBytes: getQuotaBytes(),
    fileCount: Number(fileStats.file_count || 0),
    folderCount: Number(folderStats.folder_count || 0),
    trashedCount: Number(fileStats.trashed_count || 0),
    sharedCount: Number(fileStats.shared_count || 0),
    provider: getActiveStorageProviderKind(),
  };
}

export function getFolderById(id: string): FolderItem | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM folders WHERE id = ?")
    .get(id) as FolderRow | undefined;
  return row ? mapFolder(row) : null;
}

export function getBreadcrumbs(folderId: string | null): FolderItem[] {
  if (!folderId) return [];
  const crumbs: FolderItem[] = [];
  const visited = new Set<string>();
  let currentId: string | null = folderId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = getFolderById(currentId);
    if (!folder) break;
    crumbs.unshift(folder);
    currentId = folder.parentId;
  }

  return crumbs;
}

export type DriveView = "drive" | "starred" | "shared" | "trash";

export function listDrive(options: {
  folderId?: string | null;
  view?: DriveView;
  query?: string;
}): DriveListingResponse {
  const db = getDb();
  const view: DriveView = options.view ?? "drive";
  const folderId = options.folderId ?? null;
  const search = (options.query ?? "").trim().toLowerCase();
  const likeParam = `%${search}%`;

  let folders: FolderItem[] = [];
  let files: FileItem[] = [];

  if (search) {
    if (view === "drive") {
      const folderRows = db
        .prepare(
          "SELECT * FROM folders WHERE LOWER(name) LIKE ? ORDER BY name COLLATE NOCASE ASC"
        )
        .all(likeParam) as unknown as FolderRow[];
      folders = folderRows.map(mapFolder);
    }

    const whereClause =
      view === "trash"
        ? "trashed_at IS NOT NULL"
        : view === "starred"
          ? "trashed_at IS NULL AND starred = 1"
          : view === "shared"
            ? "trashed_at IS NULL AND share_token IS NOT NULL"
            : "trashed_at IS NULL";

    const fileRows = db
      .prepare(
        `SELECT * FROM files WHERE ${whereClause} AND LOWER(name) LIKE ? ORDER BY updated_at DESC`
      )
      .all(likeParam) as unknown as FileRow[];
    files = fileRows.map(mapFile);
  } else if (view === "drive") {
    const folderRows = folderId
      ? (db
          .prepare(
            "SELECT * FROM folders WHERE parent_id = ? ORDER BY name COLLATE NOCASE ASC"
          )
          .all(folderId) as unknown as FolderRow[])
      : (db
          .prepare(
            "SELECT * FROM folders WHERE parent_id IS NULL ORDER BY name COLLATE NOCASE ASC"
          )
          .all() as unknown as FolderRow[]);
    folders = folderRows.map(mapFolder);

    const fileRows = folderId
      ? (db
          .prepare(
            "SELECT * FROM files WHERE trashed_at IS NULL AND folder_id = ? ORDER BY updated_at DESC"
          )
          .all(folderId) as unknown as FileRow[])
      : (db
          .prepare(
            "SELECT * FROM files WHERE trashed_at IS NULL AND folder_id IS NULL ORDER BY updated_at DESC"
          )
          .all() as unknown as FileRow[]);
    files = fileRows.map(mapFile);
  } else if (view === "starred") {
    const fileRows = db
      .prepare(
        "SELECT * FROM files WHERE trashed_at IS NULL AND starred = 1 ORDER BY updated_at DESC"
      )
      .all() as unknown as FileRow[];
    files = fileRows.map(mapFile);
  } else if (view === "shared") {
    const fileRows = db
      .prepare(
        "SELECT * FROM files WHERE trashed_at IS NULL AND share_token IS NOT NULL ORDER BY updated_at DESC"
      )
      .all() as unknown as FileRow[];
    files = fileRows.map(mapFile);
  } else if (view === "trash") {
    const fileRows = db
      .prepare(
        "SELECT * FROM files WHERE trashed_at IS NOT NULL ORDER BY trashed_at DESC"
      )
      .all() as unknown as FileRow[];
    files = fileRows.map(mapFile);
  }

  return {
    folders,
    files,
    breadcrumbs: view === "drive" && !search ? getBreadcrumbs(folderId) : [],
    stats: getStorageStats(),
  };
}

export function createFolder(name: string, parentId: string | null): FolderItem {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    "INSERT INTO folders (id, name, parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)"
  ).run(id, name, parentId, now, now);

  return {
    id,
    name,
    parentId,
    createdAt: now,
    updatedAt: now,
  };
}

export function renameFolder(id: string, name: string): FolderItem | null {
  const db = getDb();
  const now = new Date().toISOString();
  const result = db
    .prepare("UPDATE folders SET name = ?, updated_at = ? WHERE id = ?")
    .run(name, now, id);
  if (result.changes === 0) return null;
  return getFolderById(id);
}

/**
 * Deletes a folder and its descendant folders, moving any contained files to Trash
 * at the root so no user data is silently lost.
 */
export function deleteFolder(id: string): boolean {
  const db = getDb();
  const existing = getFolderById(id);
  if (!existing) return false;

  const now = new Date().toISOString();
  const descendantRows = db
    .prepare(
      `WITH RECURSIVE tree(id) AS (
        SELECT id FROM folders WHERE id = ?
        UNION ALL
        SELECT f.id FROM folders f JOIN tree t ON f.parent_id = t.id
      )
      SELECT id FROM tree`
    )
    .all(id) as Array<{ id: string }>;

  const ids = descendantRows.map((r) => r.id);
  const placeholders = ids.map(() => "?").join(",");

  db.prepare(
    `UPDATE files SET trashed_at = COALESCE(trashed_at, ?), folder_id = NULL, updated_at = ? WHERE folder_id IN (${placeholders})`
  ).run(now, now, ...ids);

  db.prepare("DELETE FROM folders WHERE id = ?").run(id);
  return true;
}

export function getFileById(id: string): FileItem | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM files WHERE id = ?")
    .get(id) as FileRow | undefined;
  return row ? mapFile(row) : null;
}

export function getFileByShareToken(token: string): FileItem | null {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT * FROM files WHERE share_token = ? AND trashed_at IS NULL"
    )
    .get(token) as FileRow | undefined;
  if (!row) return null;
  const file = mapFile(row);
  if (file.shareExpiresAt && new Date(file.shareExpiresAt).getTime() < Date.now()) {
    return null;
  }
  return file;
}

export function createFileRecord(input: {
  id?: string;
  name: string;
  size: number;
  mimeType: string;
  storageKey: string;
  storageProvider: StorageProviderKind;
  folderId: string | null;
}): FileItem {
  const db = getDb();
  const id = input.id ?? crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO files (
      id, name, size, mime_type, storage_key, storage_provider,
      folder_id, starred, share_token, share_expires_at, trashed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, ?, ?)`
  ).run(
    id,
    input.name,
    input.size,
    input.mimeType,
    input.storageKey,
    input.storageProvider,
    input.folderId,
    now,
    now
  );

  return getFileById(id)!;
}

export function updateFile(
  id: string,
  patch: {
    name?: string;
    folderId?: string | null;
    starred?: boolean;
    trashedAt?: string | null;
  }
): FileItem | null {
  const db = getDb();
  const existing = getFileById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const nextName = patch.name ?? existing.name;
  const nextFolderId =
    patch.folderId !== undefined ? patch.folderId : existing.folderId;
  const nextStarred =
    patch.starred !== undefined ? (patch.starred ? 1 : 0) : existing.starred ? 1 : 0;
  const nextTrashedAt =
    patch.trashedAt !== undefined ? patch.trashedAt : existing.trashedAt;

  db.prepare(
    `UPDATE files
     SET name = ?, folder_id = ?, starred = ?, trashed_at = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextName, nextFolderId, nextStarred, nextTrashedAt, now, id);

  return getFileById(id);
}

export function createShareLink(
  id: string,
  expiresInDays?: number | null
): FileItem | null {
  const db = getDb();
  const existing = getFileById(id);
  if (!existing || existing.trashedAt) return null;

  const token = existing.shareToken ?? crypto.randomBytes(12).toString("base64url");
  const expiresAt =
    expiresInDays && expiresInDays > 0
      ? new Date(Date.now() + expiresInDays * 86400_000).toISOString()
      : null;
  const now = new Date().toISOString();

  db.prepare(
    "UPDATE files SET share_token = ?, share_expires_at = ?, updated_at = ? WHERE id = ?"
  ).run(token, expiresAt, now, id);

  return getFileById(id);
}

export function revokeShareLink(id: string): FileItem | null {
  const db = getDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      "UPDATE files SET share_token = NULL, share_expires_at = NULL, updated_at = ? WHERE id = ?"
    )
    .run(now, id);
  if (result.changes === 0) return null;
  return getFileById(id);
}

export function deleteFileRecord(id: string): boolean {
  const db = getDb();
  const result = db.prepare("DELETE FROM files WHERE id = ?").run(id);
  return result.changes > 0;
}

export function listTrashedFiles(): FileItem[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM files WHERE trashed_at IS NOT NULL")
    .all() as unknown as FileRow[];
  return rows.map(mapFile);
}
