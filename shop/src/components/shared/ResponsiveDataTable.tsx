import React from "react";
import { cn } from "@/lib/utils";
import { SkeletonCard } from "./SkeletonCard";

export interface TableColumn<T> {
  header: string;
  accessor: keyof T | ((row: T) => React.ReactNode);
  className?: string;
  headerClassName?: string;
}

interface ResponsiveDataTableProps<T extends { id: string }> {
  columns: TableColumn<T>[];
  rows: T[];
  mobileLayout: (row: T) => React.ReactNode;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  emptyText?: string;
}

/**
 * Renders a Mist Lilac (#F0EDF4) header table on desktop (md+) and
 * automatically switches to stacked 12px cards on mobile (<md).
 */
export function ResponsiveDataTable<T extends { id: string }>({
  columns,
  rows,
  mobileLayout,
  onRowClick,
  loading = false,
  emptyText = "No records found.",
}: ResponsiveDataTableProps<T>) {
  if (loading) {
    return (
      <>
        <div className="hidden md:block bg-surface border border-border rounded-card p-4 space-y-3 animate-pulse shadow-card">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 bg-lilac/60 rounded-[8px]" />
          ))}
        </div>
        <div className="md:hidden space-y-3">
          {[1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="bg-surface border border-border rounded-card p-8 text-center text-sm text-muted-foreground shadow-card">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      <div className="hidden md:block bg-surface border border-border rounded-card overflow-hidden shadow-card">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-lilac-table border-b border-border text-xs font-semibold text-foreground">
              {columns.map((col, idx) => (
                <th key={idx} className={cn("py-3 px-4", col.headerClassName)}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                key={row.id}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  "text-sm text-foreground hover:bg-background transition-colors",
                  onRowClick && "cursor-pointer"
                )}
              >
                {columns.map((col, idx) => (
                  <td key={idx} className={cn("py-3.5 px-4", col.className)}>
                    {typeof col.accessor === "function"
                      ? col.accessor(row)
                      : (row[col.accessor] as React.ReactNode)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="md:hidden space-y-3">
        {rows.map((row) => (
          <div
            key={row.id}
            onClick={() => onRowClick?.(row)}
            className={cn(
              "bg-surface border border-border rounded-card p-4 shadow-card",
              onRowClick && "cursor-pointer active:scale-[0.99] transition-transform"
            )}
          >
            {mobileLayout(row)}
          </div>
        ))}
      </div>
    </>
  );
}
