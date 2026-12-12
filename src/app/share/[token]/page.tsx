import { Suspense } from "react";
import { SharedFileView } from "@/components/SharedFileView";

export default function SharePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 p-8">
          <div className="mx-auto h-64 max-w-4xl animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      }
    >
      <SharedFileView />
    </Suspense>
  );
}
