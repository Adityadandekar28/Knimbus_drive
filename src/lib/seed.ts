import crypto from "node:crypto";
import {
  claimInitialSeed,
  createFileRecord,
  createFolder,
  resetInitialSeedClaim,
} from "./db";
import { getStorageProvider } from "./storage";

const WELCOME_TEXT = `# Welcome to NimbusDrive

Your local-first Cloud File Storage & Sharing workspace is up and running!

## What you can do here
- **Drag & drop** or click **Upload** to store files locally in \`./uploads/\`.
- **Create folders** and organize files with breadcrumbs & search.
- **Preview** images, PDFs, audio, video, and text/code files directly in the browser.
- **Star** important files or move items to **Trash** (with restore or permanent delete).
- **Share** any file with a generated link (\`/share/[token]\`), with optional expiration.

## Deploy to the Cloud
When you're ready to deploy to Vercel + Supabase:
1. Copy \`.env.example\` to \`.env.local\`
2. Set \`STORAGE_PROVIDER=supabase\`, \`SUPABASE_URL\`, \`SUPABASE_SERVICE_ROLE_KEY\`, and \`SUPABASE_BUCKET\`
3. Deploy to Vercel!
`;

export async function ensureInitialSeed(): Promise<void> {
  if (!claimInitialSeed()) return;

  try {
    const provider = getStorageProvider();
    const welcomeFolder = createFolder("Getting Started", null);
    const key = `${crypto.randomUUID()}-Welcome-to-NimbusDrive.md`;
    const content = Buffer.from(WELCOME_TEXT, "utf8");

    await provider.saveFile(key, content, "text/markdown; charset=utf-8");

    createFileRecord({
      name: "Welcome-to-NimbusDrive.md",
      size: content.byteLength,
      mimeType: "text/markdown",
      storageKey: key,
      storageProvider: provider.kind,
      folderId: welcomeFolder.id,
    });
  } catch {
    resetInitialSeedClaim();
  }
}
