"use client";

import {
  FileArchive,
  FileAudio,
  FileCode2,
  File as FileGenericIcon,
  FileImage,
  FileText,
  FileVideo,
} from "lucide-react";
import { getFileCategory } from "@/lib/format";

interface FileIconProps {
  mimeType: string;
  fileName: string;
  className?: string;
}

export function FileIcon({ mimeType, fileName, className = "h-5 w-5" }: FileIconProps) {
  const category = getFileCategory(mimeType, fileName);

  switch (category) {
    case "image":
      return <FileImage className={`${className} text-emerald-600`} />;
    case "pdf":
      return <FileText className={`${className} text-rose-600`} />;
    case "video":
      return <FileVideo className={`${className} text-purple-600`} />;
    case "audio":
      return <FileAudio className={`${className} text-amber-600`} />;
    case "text":
      return <FileCode2 className={`${className} text-blue-600`} />;
    case "archive":
      return <FileArchive className={`${className} text-orange-600`} />;
    default:
      return <FileGenericIcon className={`${className} text-slate-500`} />;
  }
}
