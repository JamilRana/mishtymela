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
  { defaultLabel: string; bg: string; text: string; border: string }
> = {
  completed: {
    defaultLabel: "Completed",
    bg: "bg-[var(--green-soft)]",
    text: "text-[var(--green)]",
    border: "border-[var(--green-soft)]",
  },
  void: {
    defaultLabel: "Void",
    bg: "bg-[var(--well)]",
    text: "text-[var(--ink-3)] line-through",
    border: "border-[var(--rule-strong)]",
  },
  paid: {
    defaultLabel: "Paid",
    bg: "bg-[var(--green-soft)]",
    text: "text-[var(--green)]",
    border: "border-[var(--green-soft)]",
  },
  due: {
    defaultLabel: "Due",
    bg: "bg-[var(--amber-soft)]",
    text: "text-[var(--amber)]",
    border: "border-[var(--amber-soft)]",
  },
  in_stock: {
    defaultLabel: "In Stock",
    bg: "bg-[var(--green-soft)]",
    text: "text-[var(--green)]",
    border: "border-[var(--green-soft)]",
  },
  low_stock: {
    defaultLabel: "Low Stock",
    bg: "bg-[var(--amber-soft)]",
    text: "text-[var(--amber)]",
    border: "border-[var(--amber-soft)]",
  },
  out_of_stock: {
    defaultLabel: "Out of Stock",
    bg: "bg-[var(--red-soft)]",
    text: "text-[var(--red)]",
    border: "border-[var(--red-soft)]",
  },
  income: {
    defaultLabel: "Income",
    bg: "bg-[var(--accent-soft)]",
    text: "text-[var(--accent)]",
    border: "border-blue-200",
  },
  expense: {
    defaultLabel: "Expense",
    bg: "bg-[var(--well)]",
    text: "text-[var(--ink-2)]",
    border: "border-[var(--rule)]",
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
        "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border",
        conf.bg,
        conf.text,
        conf.border,
        className
      )}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-75" />
      {label ?? conf.defaultLabel}
    </span>
  );
};
