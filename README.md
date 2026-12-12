# NimbusDrive — Cloud File Storage & Sharing App

A local-first Cloud File Storage & Sharing app (mini Google Drive / Dropbox) built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **Node.js `node:sqlite`**, featuring a pluggable storage adapter for **Local Disk** in development and **Supabase Storage** in production.

## Features
- **Upload & Drag-and-Drop:** Multi-file upload into root or any folder with configurable storage quota enforcement.
- **Folder Organization:** Create, rename, navigate (with breadcrumbs), and delete folders.
- **In-Browser Previews:** Preview images, PDFs, audio, video, and text/code/markdown files directly in the browser.
- **Public Share Links:** Generate `/share/[token]` links with optional expiration (1, 7, or 30 days) and instant revocation.
- **Starred & Trash Views:** Star important files, move files to Trash, restore them, or permanently delete / empty Trash.
- **Cloud-Ready Storage Adapter:** Uses `./uploads/` locally by default; switch to Supabase Storage via environment variables.

## Running Locally

```powershell
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Switching to Cloud Storage (Supabase + Vercel)
1. Copy `.env.example` to `.env.local` and configure:
   ```env
   STORAGE_PROVIDER=supabase
   SUPABASE_URL=https://your-project-ref.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   SUPABASE_BUCKET=cloud-drive
   ```
2. For serverless deployments like Vercel (where local SQLite files are ephemeral), swap `src/lib/db.ts` to use Supabase Postgres / Neon Postgres while keeping the same API contracts.
