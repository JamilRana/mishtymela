import React from "react";
import { cn } from "@/lib/utils";

export type BadgeType =
  | "completed"
  | "void"
  | "paid"
  | "due"
  | "in_stock"
  | "low_stock"
  | "out_of_stock"
  | "income"
  | "expense";

interface StatusBadgeProps {
  type: BadgeType;
  label?: string;
  className?: string;
}

const BADGE_CONFIG: Record<
  BadgeType,
  { defaultLabel: string; bg: string; text: string }
> = {
  completed: {
    defaultLabel: "Completed",
    bg: "bg-success-light",
    text: "text-success-foreground",
  },
  void: {
    defaultLabel: "Void",
    bg: "bg-muted",
    text: "text-muted-foreground line-through",
  },
  paid: {
    defaultLabel: "Paid",
    bg: "bg-success-light",
    text: "text-success-foreground",
  },
  due: {
    defaultLabel: "Due",
    bg: "bg-warning-light",
    text: "text-warning-foreground",
  },
  in_stock: {
    defaultLabel: "In Stock",
    bg: "bg-success-light",
    text: "text-success-foreground",
  },
  low_stock: {
    defaultLabel: "Low Stock",
    bg: "bg-warning-light",
    text: "text-warning-foreground",
  },
  out_of_stock: {
    defaultLabel: "Out of Stock",
    bg: "bg-danger-light",
    text: "text-danger-foreground",
  },
  income: {
    defaultLabel: "Income",
    bg: "bg-success-light",
    text: "text-success-foreground",
  },
  expense: {
    defaultLabel: "Expense",
    bg: "bg-muted",
    text: "text-foreground",
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  type,
  label,
  className,
}) => {
  const conf = BADGE_CONFIG[type];
  if (!conf) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold",
        conf.bg,
        conf.text,
        className
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-80" />
      {label ?? conf.defaultLabel}
    </span>
  );
};
