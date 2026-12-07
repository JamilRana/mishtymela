"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Receipt,
  Package,
  Boxes,
  Wallet,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Store,
  LogOut,
  ShieldOff,
  User as UserIcon,
  Users,
  Truck,
  BookOpen,
  CalendarCheck,
  RotateCcw,
  Banknote,
  Search,
  Plus,
  Lock,
  MoreHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useHydratedRole } from "@/stores/role";
import { useHydratedLanguage } from "@/stores/language";
import { useHydratedOrganization } from "@/stores/organization";
import { LanguageToggle } from "./LanguageToggle";
import { SmartAlertsPopover } from "./SmartAlertsPopover";
import { getCurrentSessionAction, logoutAction, signOutEverywhereAction } from "@/actions/auth";
import { getOrganizationAction } from "@/actions/organization";
import { BrambleStage, BrambleThemeToggle } from "./BramblePrimitives";

interface NavGroup {
  groupNameBn: string;
  groupNameEn: string;
  items: Array<{
    key: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    labelBn: string;
    labelEn: string;
    badgeCount?: number;
    badgeType?: "info" | "warn";
  }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupNameBn: "বিক্রয়",
    groupNameEn: "SELL",
    items: [
      { key: "dashboard", href: "/dashboard", icon: LayoutDashboard, labelBn: "ওভারভিউ", labelEn: "Overview" },
      { key: "pos", href: "/pos", icon: Store, labelBn: "পিওএস কাউন্টার", labelEn: "POS Terminal" },
      { key: "orders", href: "/orders", icon: CalendarCheck, labelBn: "অর্ডারসমূহ", labelEn: "Orders" },
      { key: "sales", href: "/sales", icon: Receipt, labelBn: "বিক্রয় ও রসিদ", labelEn: "Sales & Invoices" },
      { key: "products", href: "/products", icon: Package, labelBn: "মিষ্টি ও পণ্য", labelEn: "Products" },
      { key: "inventory", href: "/inventory", icon: Boxes, labelBn: "মজুদ স্টক", labelEn: "Inventory" },
      { key: "returns", href: "/returns", icon: RotateCcw, labelBn: "রিটার্ন", labelEn: "Returns" },
    ],
  },
  {
    groupNameBn: "আর্থিক",
    groupNameEn: "MONEY",
    items: [
      { key: "finance", href: "/finance", icon: Wallet, labelBn: "হিসাব ও ক্যাশ", labelEn: "Finances & Cash" },
      { key: "purchases", href: "/purchases", icon: Truck, labelBn: "মালামাল ক্রয়", labelEn: "Purchases" },
      { key: "dues", href: "/dues", icon: BookOpen, labelBn: "বাকি খাতা", labelEn: "Due Ledger" },
      { key: "payroll", href: "/payroll", icon: Banknote, labelBn: "স্টাফ বেতন", labelEn: "Payroll" },
    ],
  },
  {
    groupNameBn: "সিস্টেম",
    groupNameEn: "SYSTEM",
    items: [
      { key: "reports", href: "/reports", icon: BarChart3, labelBn: "রিপোর্ট ও বিশ্লেষণ", labelEn: "Analytics" },
      { key: "contacts", href: "/contacts", icon: Users, labelBn: "কাস্টমার ও সরবরাহকারী", labelEn: "Contacts" },
      { key: "settings", href: "/settings", icon: Settings, labelBn: "দোকান সেটিংস", labelEn: "Settings" },
    ],
  },
];

interface AppShellProps {
  children: React.ReactNode;
  initialSession?: {
    userId: string;
    name: string;
    role: any;
    organizationId?: string;
  };
  initialShopInfo?: any;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  initialSession,
  initialShopInfo,
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIndex, setSearchIndex] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("sidebar_collapsed");
      if (saved !== null) {
        setCollapsed(saved === "true");
      }
    } catch {
      // ignore
    }
  }, []);

  const handleToggleCollapse = (targetState?: boolean) => {
    setCollapsed((prev) => {
      const next = typeof targetState === "boolean" ? targetState : !prev;
      try {
        localStorage.setItem("sidebar_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const { activeRole, activeUserName, setActiveRole, canAccess } = useHydratedRole();
  const { language, t } = useHydratedLanguage();
  const isBn = language === "bn";
  const { shopInfo, setShopInfo } = useHydratedOrganization();
  const shopName = shopInfo.name || initialShopInfo?.name || (isBn ? "মিষ্টি মেলা" : "Mishty Mela");

  React.useEffect(() => {
    if (initialSession) {
      setActiveRole(initialSession.role, initialSession.name);
    } else {
      getCurrentSessionAction().then((session) => {
        if (session) {
          setActiveRole(session.role, session.name);
        }
      });
    }

    if (initialShopInfo) {
      setShopInfo(initialShopInfo);
    } else {
      getOrganizationAction().then((org) => {
        if (org) {
          setShopInfo(org);
        }
      });
    }
  }, [initialSession, initialShopInfo, setActiveRole, setShopInfo]);

  const handleLogout = async () => {
    await logoutAction();
    window.location.href = "/login";
  };

  const handleSignOutEverywhere = async () => {
    const ok = window.confirm(
      isBn ? "সব ডিভাইস থেকে লগআউট করবেন? এই কম্পিউটারসহ সব জায়গায় লগইন বন্ধ হবে।" : "Sign out on every device, including this one?"
    );
    if (!ok) return;
    await signOutEverywhereAction();
    window.location.href = "/login";
  };

  const getCurrentModule = (path: string): string => {
    if (path.startsWith("/pos")) return "pos";
    if (path.startsWith("/sales")) return "sales";
    if (path.startsWith("/orders")) return "orders";
    if (path.startsWith("/products")) return "products";
    if (path.startsWith("/inventory")) return "inventory";
    if (path.startsWith("/finance")) return "finance";
    if (path.startsWith("/reports")) return "reports";
    if (path.startsWith("/settings")) return "settings";
    if (path.startsWith("/profile")) return "profile";
    return "dashboard";
  };

  const currentModule = getCurrentModule(pathname);
  const isAuthorized = canAccess(currentModule as any);

  const searchableItems = useMemo(() => {
    const all = NAV_GROUPS.flatMap((g) =>
      g.items
        .filter((item) => canAccess(item.key as any))
        .map((item) => ({
          ...item,
          groupBn: g.groupNameBn,
          groupEn: g.groupNameEn,
        }))
    );
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.labelBn.toLowerCase().includes(q) ||
        item.labelEn.toLowerCase().includes(q) ||
        item.href.toLowerCase().includes(q)
    );
  }, [searchQuery, canAccess]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col md:flex-row relative selection:bg-[var(--accent-soft)] selection:text-[var(--ink)] font-sans">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[var(--accent)] focus:text-[var(--accent-ink)] focus:text-xs focus:font-bold"
      >
        {isBn ? "মূল অংশে যান" : "Skip to main content"}
      </a>
      {/* Background Ambient Lighting Stage */}
      <BrambleStage />

      {/* Mobile Top Bar (Simplified: Branch Name + Hamburger) */}
      <div className="md:hidden flex items-center justify-between px-4 h-16 bg-surface border-b border-border sticky top-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 text-foreground bg-background border border-border rounded-control"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex flex-col min-w-0">
            <span className="font-bold text-foreground text-sm leading-tight truncate max-w-[160px]">
              {isBn ? "ত্রিশাল শাখা" : "Trishal Branch"}
            </span>
            <span className="text-[11px] text-muted-foreground truncate">
              {shopName}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <LanguageToggle />
          <SmartAlertsPopover />
        </div>
      </div>

      {/* Desktop Sidebar (Plum Ink #2A1E3B) */}
      <aside
        className={cn(
          "hidden md:flex flex-col m-3 lg:m-4 rounded-card bg-[#2A1E3B] text-white shrink-0 sticky top-4 h-[calc(100vh-2rem)] z-30 transition-all duration-200 select-none overflow-hidden shadow-card",
          collapsed ? "w-[72px]" : "w-[240px]"
        )}
      >
        {/* Brand & Store Header */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-white/10">
          {!collapsed ? (
            <>
              <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-control bg-terra flex items-center justify-center text-white font-bold text-base shrink-0">
                  মি
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-bold text-white text-sm leading-tight truncate">
                    {shopName}
                  </span>
                  <span className="text-xs text-white/70 truncate">
                    {isBn ? "ত্রিশাল শাখা" : "Trishal Branch"}
                  </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => handleToggleCollapse(true)}
                className="text-white/70 hover:text-white p-1.5 rounded-control hover:bg-white/10 transition-colors shrink-0"
                title="সাইডবার সংকুচিত করুন"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </>
          ) : (
            <div className="w-full flex items-center justify-center">
              <button
                type="button"
                onClick={() => handleToggleCollapse(false)}
                className="w-9 h-9 rounded-control bg-terra flex items-center justify-center text-white font-bold text-sm transition-opacity hover:opacity-90"
                title="সাইডবার প্রসারিত করুন"
              >
                মি
              </button>
            </div>
          )}
        </div>

        {/* Grouped Navigation Links */}
        <nav className="flex-1 px-3 py-3 space-y-4 overflow-y-auto custom-scrollbar">
          {NAV_GROUPS.map((group, gIdx) => {
            const accessibleItems = group.items.filter((item) => canAccess(item.key as any));
            if (accessibleItems.length === 0) return null;

            return (
              <div key={gIdx} className="space-y-1">
                {!collapsed && (
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-white/50 mb-1">
                    {isBn ? group.groupNameBn : group.groupNameEn}
                  </p>
                )}
                {accessibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    item.href === "/dashboard"
                      ? pathname === "/dashboard"
                      : pathname === item.href || pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? (isBn ? item.labelBn : item.labelEn) : undefined}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2 rounded-control text-xs sm:text-sm font-medium transition-all group relative",
                        isActive
                          ? "bg-[#E6E1F2] text-[#2A1E3B] font-semibold"
                          : "text-white/80 hover:bg-white/10 hover:text-white",
                        collapsed && "justify-center px-0"
                      )}
                    >
                      <Icon
                        className={cn(
                          "w-4 h-4 shrink-0 transition-colors",
                          isActive ? "text-[#2A1E3B]" : "text-white/70 group-hover:text-white"
                        )}
                      />
                      {!collapsed && (
                        <span className="truncate flex-1">
                          {isBn ? item.labelBn : item.labelEn}
                        </span>
                      )}
                      {!collapsed && item.badgeCount && (
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded-full text-xs font-bold",
                            item.badgeType === "warn"
                              ? "bg-warning-light text-warning-foreground"
                              : "bg-white/15 text-white"
                          )}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Sidebar Footer: Live Store Pill & Rail Collapse */}
        <div className="p-3 border-t border-white/10 flex flex-col gap-2">
          {!collapsed ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#E6F4EA] text-[#16845B] text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#16845B]" />
                <span>{isBn ? "দোকান চালু আছে" : "Store is live"}</span>
              </div>
              <button
                type="button"
                onClick={() => handleToggleCollapse(true)}
                className="p-1.5 text-white/70 hover:text-white rounded-control hover:bg-white/10 transition-colors"
                title="সাইডবার সংকুচিত করুন"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#16845B]" title="Store is live" />
              <button
                type="button"
                onClick={() => handleToggleCollapse(false)}
                className="p-1.5 text-[var(--ink-3)] hover:text-[var(--ink)] rounded-lg hover:bg-[var(--hover)] transition-colors"
                title="সাইডবার প্রসারিত করুন"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Profile & Signout Row */}
          {!collapsed && (
            <div className="flex items-center justify-between pt-1 text-xs">
              <Link
                href="/profile"
                className="flex items-center gap-2 overflow-hidden hover:opacity-85 transition-opacity flex-1 min-w-0"
              >
                <div className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--rule)] flex items-center justify-center font-bold text-xs shrink-0">
                  {activeUserName.charAt(0) || "U"}
                </div>
                <div className="flex flex-col truncate">
                  <span className="font-semibold text-[var(--ink)] truncate leading-tight">
                    {activeUserName}
                  </span>
                  <span className="text-xs text-[var(--accent)] font-bold">
                    {activeRole}
                  </span>
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="p-1 text-[var(--ink-3)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] dark:hover:bg-red-950/30 rounded transition-colors"
                title={isBn ? "লগআউট" : "Sign out"}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleSignOutEverywhere}
                className="p-1 text-[var(--ink-3)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] rounded transition-colors"
                title={isBn ? "সব ডিভাইস থেকে লগআউট" : "Sign out everywhere"}
              >
                <ShieldOff className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col p-3 lg:p-4 z-10">
        {/* Topbar */}
        <header className="rounded-[var(--r-sm)] bg-[var(--sheet-solid)] border border-[var(--rule)] px-4 py-2.5 flex items-center justify-between gap-3 mb-4 shrink-0">
          {/* Quick Navigation Search (Cmd/Ctrl + K) */}
          <div ref={searchContainerRef} className="flex-1 max-w-md relative flex items-center">
            <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onFocus={() => {
                setSearchOpen(true);
                setSearchIndex(0);
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
                setSearchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setSearchIndex((i) => Math.min(i + 1, Math.max(0, searchableItems.length - 1)));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setSearchIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && searchableItems[searchIndex]) {
                  e.preventDefault();
                  router.push(searchableItems[searchIndex].href);
                  setSearchOpen(false);
                  setSearchQuery("");
                  searchInputRef.current?.blur();
                } else if (e.key === "Escape") {
                  setSearchOpen(false);
                  searchInputRef.current?.blur();
                }
              }}
              aria-label={isBn ? "মডিউল খুঁজুন" : "Quick jump to module"}
              placeholder={isBn ? "পেজ বা মডিউলে যান..." : "Jump to page or module..."}
              className="w-full bg-[var(--well)] hover:bg-[var(--hover)] focus:bg-[var(--sheet-solid)] border border-[var(--rule)] rounded-[var(--r-sm)] pl-9 pr-12 py-1.5 text-xs text-[var(--ink)] placeholder-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] transition-all"
            />
            <kbd className="absolute right-3 px-1.5 py-0.5 text-xs font-mono text-[var(--ink-3)] bg-[var(--well)] border border-[var(--rule)] rounded pointer-events-none">
              ⌘K
            </kbd>

            {searchOpen && (
              <div
                role="listbox"
                aria-label={isBn ? "নেভিগেশন ফলাফল" : "Navigation results"}
                className="absolute left-0 right-0 top-full mt-1.5 bg-[var(--sheet-solid)] border border-[var(--rule-strong)] rounded-[var(--r-sm)] shadow-lg py-1.5 z-50 max-h-72 overflow-y-auto"
              >
                {searchableItems.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[var(--ink-3)]">
                    {isBn ? "কোনো মডিউল পাওয়া যায়নি" : "No matching pages"}
                  </div>
                ) : (
                  searchableItems.map((item, idx) => {
                    const Icon = item.icon;
                    const active = idx === searchIndex;
                    return (
                      <button
                        key={item.href}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setSearchIndex(idx)}
                        onClick={() => {
                          router.push(item.href);
                          setSearchOpen(false);
                          setSearchQuery("");
                        }}
                        className={cn(
                          "w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors",
                          active
                            ? "bg-[var(--accent-soft)] text-[var(--accent)] font-semibold"
                            : "text-[var(--ink-2)] hover:bg-[var(--hover)]"
                        )}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{isBn ? item.labelBn : item.labelEn}</span>
                        </span>
                        <span className="text-xs text-[var(--ink-3)] shrink-0">
                          {isBn ? item.groupBn : item.groupEn}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Right Action Icons & Profile */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Primary POS button */}
            <Link
              href="/pos"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--primary-hover)] text-[var(--accent-ink)] text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isBn ? "নতুন রসিদ" : "New Sale"}</span>
            </Link>

            {/* Light / Dark Mode Toggle */}
            <BrambleThemeToggle />

            {/* Language Switch */}
            <LanguageToggle />

            {/* Notifications Popover */}
            <SmartAlertsPopover />

            {/* User Profile Avatar Pill */}
            <Link
              href="/profile"
              className="flex items-center gap-1.5 p-1 rounded-[var(--r-sm)] hover:bg-[var(--hover)] transition-colors"
              title={activeUserName}
            >
              <div className="w-7 h-7 rounded-full bg-[var(--well)] border border-[var(--rule-strong)] text-[var(--ink)] flex items-center justify-center font-bold text-xs">
                {activeUserName.slice(0, 2).toUpperCase()}
              </div>
            </Link>
          </div>
        </header>

        {/* Content Body with Guard */}
        <main id="main-content" className="flex-1 min-w-0 overflow-y-auto pb-32 md:pb-8">
          {isAuthorized ? (
            children
          ) : (
            <div className="bramble-card p-12 text-center max-w-lg mx-auto my-12">
              <div className="w-14 h-14 rounded-[var(--r)] bg-red-100 dark:bg-red-900/30 text-[var(--red)] flex items-center justify-center mx-auto mb-4">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[var(--ink)] mb-1">
                {t("accessDeniedTitle")}
              </h2>
              <p className="text-xs text-[var(--ink-3)] mb-6 leading-relaxed">
                {activeRole === "CASHIER" ? t("accessDeniedCashier") : t("accessDeniedManager")}
              </p>
              <Link
                href="/pos"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[var(--accent)] text-white rounded-[var(--r-sm)] text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                <Store className="w-4 h-4" />
                <span>{t("goToPos")}</span>
              </Link>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Floating Action Button (New Sale) */}
      <Link
        href="/pos"
        aria-label={isBn ? "নতুন বিক্রি" : "New Sale"}
        className="md:hidden fixed right-4 bottom-24 z-40 h-14 px-5 rounded-full bg-terra hover:bg-terra-hover text-white font-semibold text-sm flex items-center gap-2 shadow-lg"
      >
        <Plus className="w-5 h-5" />
        <span>{isBn ? "নতুন বিক্রি" : "New Sale"}</span>
      </Link>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-surface border-t border-border grid grid-cols-5 items-center px-1">
        {[
          { href: "/dashboard", label: isBn ? "হোম" : "Overview", icon: LayoutDashboard },
          { href: "/pos", label: "POS", icon: ShoppingBag },
          { href: "/orders", label: isBn ? "অর্ডার" : "Orders", icon: Receipt },
          { href: "/products", label: isBn ? "পণ্য" : "Products", icon: Package },
        ].map(({ href, label, icon: Icon }) => {
          const active =
            href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium transition-colors",
                active ? "text-foreground font-semibold" : "text-muted-foreground"
              )}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-terra rounded-full" />
              )}
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="relative flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-muted-foreground"
        >
          <Menu className="w-5 h-5" />
          <span>{isBn ? "মেনু" : "Menu"}</span>
        </button>
      </nav>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/50 flex">
          <div className="w-72 bg-[#2A1E3B] text-white h-full p-4 flex flex-col justify-between shadow-2xl">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-control bg-terra flex items-center justify-center text-white font-bold text-sm">
                    মি
                  </div>
                  <div>
                    <span className="font-bold text-white text-sm">{shopName}</span>
                    <p className="text-xs text-white/70 font-semibold">{activeRole}</p>
                  </div>
                </div>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-white/70 hover:text-white rounded-control hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="py-2.5 border-b border-white/10 flex items-center justify-between">
                <BrambleThemeToggle />
                <LanguageToggle />
              </div>

              <nav className="mt-3 space-y-1 max-h-[60vh] overflow-y-auto">
                {NAV_GROUPS.flatMap((g) => g.items)
                  .filter((item) => canAccess(item.key as any))
                  .map((item) => {
                    const Icon = item.icon;
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "flex items-center gap-3 px-3 py-2 rounded-control text-xs font-medium transition-colors",
                          isActive
                            ? "bg-[#E6E1F2] text-[#2A1E3B] font-semibold"
                            : "text-white/80 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{isBn ? item.labelBn : item.labelEn}</span>
                      </Link>
                    );
                  })}
              </nav>
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{activeUserName}</span>
                <button
                  onClick={handleLogout}
                  className="text-red-300 font-medium hover:underline"
                >
                  {isBn ? "লগআউট" : "Sign out"}
                </button>
              </div>
              <button type="button" onClick={handleSignOutEverywhere} className="text-xs text-white/70 hover:underline text-left">
                {isBn ? "সব ডিভাইস থেকে লগআউট" : "Sign out everywhere"}
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}
    </div>
  );
};
