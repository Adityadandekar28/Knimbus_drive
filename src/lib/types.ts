export type StorageProviderKind = "local" | "supabase";

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FileItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  storageKey: string;
  storageProvider: StorageProviderKind;
  folderId: string | null;
  starred: boolean;
  shareToken: string | null;
  shareExpiresAt: string | null;
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StorageStats {
  totalBytes: number;
  quotaBytes: number;
  fileCount: number;
  folderCount: number;
  trashedCount: number;
  sharedCount: number;
  provider: StorageProviderKind;
}

export interface DriveListingResponse {
  folders: FolderItem[];
  files: FileItem[];
  breadcrumbs: FolderItem[];
  stats: StorageStats;
}
