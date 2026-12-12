import { mkdir, readFile, rm, access, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageProviderKind } from "./types";

export interface StorageProvider {
  readonly kind: StorageProviderKind;
  saveFile(key: string, data: Buffer, mimeType: string): Promise<void>;
  readFile(key: string): Promise<Buffer>;
  deleteFile(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

const UPLOADS_ROOT = path.resolve(process.cwd(), "uploads");

/**
 * Resolves a storage key safely inside UPLOADS_ROOT to prevent path traversal.
 */
function resolveLocalKey(key: string): string {
  const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(UPLOADS_ROOT, normalized);
  if (!resolved.startsWith(UPLOADS_ROOT + path.sep) && resolved !== UPLOADS_ROOT) {
    throw new Error("Invalid storage key path");
  }
  return resolved;
}

class LocalStorageProvider implements StorageProvider {
  readonly kind = "local" as const;

  async saveFile(key: string, data: Buffer): Promise<void> {
    const target = resolveLocalKey(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async readFile(key: string): Promise<Buffer> {
    const target = resolveLocalKey(key);
    return readFile(target);
  }

  async deleteFile(key: string): Promise<void> {
    const target = resolveLocalKey(key);
    await rm(target, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await access(resolveLocalKey(key));
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Cloud-ready Supabase Storage adapter using REST fetch (no extra SDK required).
 * Activate by setting STORAGE_PROVIDER=supabase, SUPABASE_URL,
 * SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_BUCKET in .env.local.
 */
class SupabaseStorageProvider implements StorageProvider {
  readonly kind = "supabase" as const;
  private readonly baseUrl: string;
  private readonly serviceKey: string;
  private readonly bucket: string;

  constructor() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error(
        "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when STORAGE_PROVIDER=supabase"
      );
    }
    this.baseUrl = url.replace(/\/+$/, "");
    this.serviceKey = key;
    this.bucket = process.env.SUPABASE_BUCKET || "cloud-drive";
  }

  private objectUrl(key: string): string {
    const encodedKey = key
      .split("/")
      .map((segment) => encodeURIComponent(segment))
      .join("/");
    return `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodedKey}`;
  }

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.serviceKey}`,
      apikey: this.serviceKey,
      ...extra,
    };
  }

  async saveFile(key: string, data: Buffer, mimeType: string): Promise<void> {
    const res = await fetch(this.objectUrl(key), {
      method: "POST",
      headers: this.authHeaders({
        "Content-Type": mimeType || "application/octet-stream",
        "x-upsert": "true",
      }),
      body: new Uint8Array(data),
    });
    if (!res.ok) {
      throw new Error(`Supabase upload failed (${res.status}): ${await res.text()}`);
    }
  }

  async readFile(key: string): Promise<Buffer> {
    const res = await fetch(this.objectUrl(key), {
      headers: this.authHeaders(),
    });
    if (!res.ok) {
      throw new Error(`Supabase download failed (${res.status})`);
    }
    return Buffer.from(await res.arrayBuffer());
  }

  async deleteFile(key: string): Promise<void> {
    const res = await fetch(this.objectUrl(key), {
      method: "DELETE",
      headers: this.authHeaders(),
    });
    if (!res.ok && res.status !== 404) {
      throw new Error(`Supabase delete failed (${res.status})`);
    }
  }

  async exists(key: string): Promise<boolean> {
    const res = await fetch(this.objectUrl(key), {
      method: "HEAD",
      headers: this.authHeaders(),
    });
    return res.ok;
  }
}

export function getActiveStorageProviderKind(): StorageProviderKind {
  return process.env.STORAGE_PROVIDER === "supabase" ? "supabase" : "local";
}

export function getStorageProvider(kind?: StorageProviderKind): StorageProvider {
  const target = kind ?? getActiveStorageProviderKind();
  if (target === "supabase") {
    return new SupabaseStorageProvider();
  }
  return new LocalStorageProvider();
}
