"use client";

import React, { useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { useLanguageStore } from "@/stores/language";
import { cn } from "@/lib/utils";

export const LanguageToggle: React.FC<{ className?: string }> = ({ className }) => {
  const { language, setLanguage } = useLanguageStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className={cn("flex items-center gap-1 text-xs px-2 py-1 bg-[var(--well)] border border-[var(--rule)] rounded-lg", className)}>
        <Globe className="w-3.5 h-3.5 text-[var(--ink-3)]" />
        <span className="font-semibold text-[var(--ink-2)]">বাংলা</span>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "inline-flex items-center bg-[var(--well)] p-0.5 rounded-lg border border-[var(--rule)] text-xs font-semibold select-none",
        className
      )}
    >
      <button
        type="button"
        aria-pressed={language === "bn"}
        onClick={() => setLanguage("bn")}
        className={cn(
          "px-2.5 py-1 rounded-md text-xs transition-colors",
          language === "bn"
            ? "bg-[var(--accent)] text-[var(--accent-ink)] font-bold"
            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
        )}
      >
        বাংলা
      </button>
      <button
        type="button"
        aria-pressed={language === "en"}
        onClick={() => setLanguage("en")}
        className={cn(
          "px-2.5 py-1 rounded-md text-xs transition-colors",
          language === "en"
            ? "bg-[var(--accent)] text-[var(--accent-ink)] font-bold"
            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
        )}
      >
        EN
      </button>
    </div>
  );
};
