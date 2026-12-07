import React from "react";
import { cn } from "@/lib/utils";

/** Loading placeholder matching the 12px-radius Polished Premium card. */
export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "bg-surface border border-border rounded-card p-5 animate-pulse shadow-card",
        className
      )}
    >
      <div className="h-3 w-24 bg-lilac rounded mb-3" />
      <div className="h-8 w-32 bg-lilac rounded mb-2" />
      <div className="h-3 w-40 bg-lilac rounded" />
    </div>
  );
}
