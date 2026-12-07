"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { SkeletonCard } from "./SkeletonCard";

interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  viewHref?: string;
  viewLabel?: string;
  loading?: boolean;
  className?: string;
  withBeam?: boolean;
}

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  subtitle,
  icon,
  badge,
  viewHref,
  viewLabel = "View",
  loading = false,
  className,
}) => {
  if (loading) {
    return <SkeletonCard className={className} />;
  }

  return (
    <div
      className={cn(
        "bramble-card bg-surface border border-border rounded-card p-4 sm:p-5 flex flex-col justify-between gap-2 shadow-card",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 text-muted-foreground">
        <span className="text-xs font-medium">{label}</span>
        {viewHref ? (
          <Link
            href={viewHref}
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary underline underline-offset-2 hover:opacity-80"
          >
            {viewLabel}
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        ) : (
          icon && <span className="shrink-0 text-muted-foreground [&_svg]:w-4 [&_svg]:h-4">{icon}</span>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 my-0.5">
        <div className="text-2xl sm:text-3xl font-bold text-foreground tabular-nums tracking-tight">
          {value}
        </div>
        {badge}
      </div>
      {subtitle && (
        <div className="text-xs text-muted-foreground flex items-center gap-1.5 pt-2 border-t border-border/70">
          {subtitle}
        </div>
      )}
    </div>
  );
};
