# NimbusDrive — Cloud File Storage & Sharing App

A local-first Cloud File Storage & Sharing app (mini Google Drive / Dropbox) built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **Node.js `node:sqlite`**, featuring a pluggable storage adapter for **Local Disk** in development and **Supabase Storage** in production.

## Features
- **Upload & Drag-and-Drop:** Multi-file upload into root or any folder with configurable storage quota enforcement.
- **Folder Organization:** Create, rename, navigate (with breadcrumbs), and delete folders.
- **In-Browser Previews:** Preview images, PDFs, audio, video, and text/code/markdown files directly in the browser.
- **Public Share Links:** Generate `/share/[token]` links with optional expiration (1, 7, or 30 days) and instant revocation.
- **Starred & Trash Views:** Star important files, move files to Trash, restore them, or permanently delete / empty Trash.
- **Cloud-Ready Storage Adapter:** Uses `./uploads/` locally by default; switch to Supabase Storage via environment variables.

