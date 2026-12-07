"use client";

import React, { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Search,
  Receipt,
  X,
  CreditCard,
  Ban,
  Printer,
  AlertCircle,
  Clock,
  User,
  ShoppingBag,
  Edit3,
  Check,
  RotateCcw,
  Calendar,
} from "lucide-react";
import { MoneyText, formatMoney } from "@/components/shared/MoneyText";
import { DateTimeText, formatDhakaDate } from "@/components/shared/DateTimeText";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { ResponsiveDataTable } from "@/components/shared/ResponsiveDataTable";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Pagination } from "@/components/shared/Pagination";
import { TableSkeleton } from "@/components/shared/Skeleton";
import { recordSalePaymentAction, voidSaleAction, updateSaleAction } from "@/actions/sales";
import { toBnDigits } from "@/lib/bangla-numbers";
import { useHydratedLanguage } from "@/stores/language";
import { useOrganizationStore } from "@/stores/organization";
import { cn } from "@/lib/utils";

interface SaleTransaction {
  id: string;
  amount: number;
  accountName: string;
  occurredAt: string;
  voidedAt: string | null;
}

interface SaleItemData {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  lineTotal: number;
}

interface SaleRecord {
  id: string;
  invoiceNo: string;
  customerName: string;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  due: number;
  status: "COMPLETED" | "VOID";
  createdAt: string;
  voidedAt: string | null;
  items: SaleItemData[];
  transactions: SaleTransaction[];
}

interface SalesAccount {
  id: string;
  name: string;
}

interface SalesManagerProps {
  sales: SaleRecord[];
  totalCount?: number;
  currentPage?: number;
  pageSize?: number;
  totalPages?: number;
  periodSummary?: {
    totalRevenue: number;
    totalPaid: number;
    totalDue: number;
    period: string;
    label: string;
  };
  accounts: SalesAccount[];
  shopProfile?: {
    name?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    vatNumber?: string | null;
    receiptFooter?: string | null;
  } | null;
}

export const SalesManager: React.FC<SalesManagerProps> = ({
  sales,
  totalCount,
  currentPage,
  pageSize: initialPageSize = 25,
  periodSummary,
  accounts,
  shopProfile,
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t, language } = useHydratedLanguage();

  const isServerPaginated = totalCount !== undefined;
  const currentQ = searchParams.get("q") || "";
  const currentStatus = searchParams.get("status") || "all";
  const currentPeriod = searchParams.get("period") || "today";
  const currentStart = searchParams.get("startDate") || "";
  const currentEnd = searchParams.get("endDate") || "";

  const [periodFilter, setPeriodFilter] = useState(currentPeriod);
  const [customStart, setCustomStart] = useState(currentStart);
  const [customEnd, setCustomEnd] = useState(currentEnd);
  const [isPending, startTransition] = useTransition();

  const storedShop = useOrganizationStore((s) => s.shopInfo);
  const activeShop = {
    name: shopProfile?.name || storedShop.name,
    address: shopProfile?.address || storedShop.address,
    phone: shopProfile?.phone || storedShop.phone,
    email: shopProfile?.email || storedShop.email,
    vatNumber: shopProfile?.vatNumber || storedShop.vatNumber,
    receiptFooter: shopProfile?.receiptFooter || storedShop.receiptFooter,
  };

  const [search, setSearch] = useState(currentQ);
  const [statusFilter, setStatusFilter] = useState(currentStatus);
  const [selectedSale, setSelectedSale] = useState<SaleRecord | null>(null);

  // Invoice Display & Language Options (Default is Bangla and Thermal)
  const [invoiceLang, setInvoiceLang] = useState<"bn" | "en">("bn");

  // Admin Invoice Editing State
  const [isEditingInvoice, setIsEditingInvoice] = useState(false);
  const [editCustomerName, setEditCustomerName] = useState("");
  const [editDiscount, setEditDiscount] = useState("0");
  const [editPaid, setEditPaid] = useState("0");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);

  // Collect Payment dialog state
  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [collectAmount, setCollectAmount] = useState("");
  const [collectAccountId, setCollectAccountId] = useState(accounts[0]?.id ?? "");
  const [isCollecting, setIsCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);

  // Void confirmation dialog state
  const [voidConfirmOpen, setVoidConfirmOpen] = useState(false);
  const [isVoiding, setIsVoiding] = useState(false);

  // Client pagination fallback state
  const [clientPage, setClientPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const activePage = isServerPaginated ? (currentPage ?? 1) : clientPage;

  // Navigation handlers for server pagination
  const handlePageChange = (newPage: number) => {
    if (isServerPaginated) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("page", String(newPage));
      router.push(`/sales?${params.toString()}`);
    } else {
      setClientPage(newPage);
    }
  };

  const handlePageSizeChange = (newSize: number) => {
    setPageSize(newSize);
    if (isServerPaginated) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("pageSize", String(newSize));
      params.set("page", "1");
      router.push(`/sales?${params.toString()}`);
    }
  };

  const handlePeriodChange = (newPeriod: string) => {
    setPeriodFilter(newPeriod);
    const params = new URLSearchParams(searchParams.toString());
    params.set("period", newPeriod);
    params.set("page", "1");
    if (newPeriod !== "custom") {
      params.delete("startDate");
      params.delete("endDate");
      startTransition(() => {
        router.push(`/sales?${params.toString()}`);
      });
    }
  };

  const handleCustomDateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    params.set("period", "custom");
    params.set("startDate", customStart);
    params.set("endDate", customEnd);
    params.set("page", "1");
    startTransition(() => {
      router.push(`/sales?${params.toString()}`);
    });
  };

  const handleStatusChange = (newStatus: string) => {
    setStatusFilter(newStatus);
    if (isServerPaginated) {
      const params = new URLSearchParams(searchParams.toString());
      if (newStatus !== "all") {
        params.set("status", newStatus);
      } else {
        params.delete("status");
      }
      params.set("page", "1");
      startTransition(() => {
        router.push(`/sales?${params.toString()}`);
      });
    }
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isServerPaginated) {
      const params = new URLSearchParams(searchParams.toString());
      if (search.trim()) {
        params.set("q", search.trim());
      } else {
        params.delete("q");
      }
      params.set("page", "1");
      startTransition(() => {
        router.push(`/sales?${params.toString()}`);
      });
    }
  };

  // If server paginated, sales are already sliced by server
  const filtered = isServerPaginated
    ? sales
    : sales.filter((s) => {
        const q = search.trim().toLowerCase();
        const matchesSearch =
          q === "" ||
          s.invoiceNo.toLowerCase().includes(q) ||
          s.customerName.toLowerCase().includes(q);

        let matchesStatus = true;
        if (statusFilter === "paid") matchesStatus = s.status === "COMPLETED" && s.due <= 0;
        else if (statusFilter === "due") matchesStatus = s.status === "COMPLETED" && s.due > 0;
        else if (statusFilter === "void") matchesStatus = s.status === "VOID";

        return matchesSearch && matchesStatus;
      });

  const paginatedSales = isServerPaginated ? sales : filtered.slice((clientPage - 1) * pageSize, clientPage * pageSize);
  const totalItemsCount = isServerPaginated ? (totalCount ?? sales.length) : filtered.length;

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale || !collectAmount || !collectAccountId) return;
    setCollectError(null);
    setIsCollecting(true);

    try {
      const res = await recordSalePaymentAction({
        saleId: selectedSale.id,
        amount: Number(collectAmount),
        accountId: collectAccountId,
      });

      if (!res.success) {
        setCollectError(res.error);
        return;
      }

      setCollectModalOpen(false);
      setSelectedSale(null);
      setCollectAmount("");
    } catch (err: any) {
      setCollectError(err?.message || "Failed to record payment");
    } finally {
      setIsCollecting(false);
    }
  };

  const handleVoidSale = async () => {
    if (!selectedSale) return;
    setIsVoiding(true);
    try {
      const res = await voidSaleAction(selectedSale.id);
      if (!res.success) {
        alert(res.error);
        return;
      }
      setSelectedSale(null);
      setVoidConfirmOpen(false);
    } catch (err: any) {
      alert(err?.message || "Failed to void sale");
    } finally {
      setIsVoiding(false);
    }
  };

  const handleSaveInvoiceEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSale) return;
    setEditError(null);
    setEditSuccess(null);
    setIsSavingEdit(true);

    try {
      const res = await updateSaleAction({
        saleId: selectedSale.id,
        customerName: editCustomerName.trim(),
        discount: Number(editDiscount || 0),
        paid: Number(editPaid || 0),
      });

      if (!res.success) {
        setEditError(res.error);
        return;
      }

      // Update current modal state
      setSelectedSale({
        ...selectedSale,
        customerName: res.sale.customerName,
        discount: res.sale.discount,
        total: res.sale.total,
        paid: res.sale.paid,
        due: res.sale.due,
      });

      setEditSuccess(
        invoiceLang === "bn"
          ? "ইনভয়েস সফলভাবে আপডেট হয়েছে!"
          : "Invoice details updated successfully!"
      );
      setIsEditingInvoice(false);
    } catch (err: any) {
      setEditError(err?.message || "Failed to update invoice");
    } finally {
      setIsSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Date & Period Filtering Bar (Default: Today) */}
      <div className="bg-[var(--sheet)] p-3.5 border border-[var(--rule)] rounded-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-md bg-[var(--red-soft)] text-[var(--red)] flex items-center justify-center font-bold">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--ink)]">বিক্রয় সময়কাল</span>
                <span className="px-2 py-0.5 rounded text-xs font-bold bg-rose-100 text-[var(--red)]">
                  {periodSummary?.label || "আজ"}
                </span>
              </div>
              <p className="text-xs text-[var(--ink-3)]">
                ডিফল্টভাবে আজকের বিক্রয় প্রদর্শিত হচ্ছে
              </p>
            </div>
          </div>

          {/* Quick Period Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[var(--well)] p-1 rounded-md text-xs font-semibold">
            {(
              [
                { id: "today", label: "আজ (Today)" },
                { id: "yesterday", label: "গতকাল" },
                { id: "this_month", label: "এই মাস" },
                { id: "all", label: "সব বিক্রয়" },
                { id: "custom", label: "তারিখ রেঞ্জ" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePeriodChange(p.id)}
                className={cn(
                  "px-3 py-1 rounded transition-all cursor-pointer",
                  periodFilter === p.id
                    ? "bg-[var(--sheet)] text-[var(--red)] font-bold"
                    : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Range Selector */}
        {periodFilter === "custom" && (
          <form
            onSubmit={handleCustomDateSubmit}
            className="flex flex-wrap items-end gap-2.5 pt-2.5 border-t border-[var(--rule)] text-xs animate-in fade-in"
          >
            <div>
              <label className="text-[var(--ink-3)] font-medium block mb-1">শুরুর তারিখ</label>
              <input
                type="date"
                required
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-2.5 py-1 bg-[var(--sheet)] border border-[var(--rule)] rounded font-semibold text-[var(--ink)] text-xs"
              />
            </div>
            <div>
              <label className="text-[var(--ink-3)] font-medium block mb-1">শেষের তারিখ</label>
              <input
                type="date"
                required
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-2.5 py-1 bg-[var(--sheet)] border border-[var(--rule)] rounded font-semibold text-[var(--ink)] text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={isPending}
              className="px-3 py-1 bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white rounded font-bold transition-colors cursor-pointer"
            >
              {isPending ? "ফিল্টার হচ্ছে..." : "ফিল্টার করুন"}
            </button>
          </form>
        )}

        {/* Selected Period Metrics Strip */}
        {periodSummary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2.5 border-t border-[var(--rule)] text-xs">
            <div className="p-2.5 bg-[var(--well)] rounded border border-[var(--rule)]">
              <span className="text-xs text-[var(--ink-3)] block font-medium">মোট বিক্রয়</span>
              <span className="font-bold text-[var(--ink)] text-sm font-mono mt-0.5 block">
                <MoneyText amount={periodSummary.totalRevenue} />
              </span>
            </div>
            <div className="p-2.5 bg-[var(--green-soft)]/60 rounded border border-[var(--green-soft)]">
              <span className="text-xs text-[var(--green)] block font-medium">মোট আদায় (নগদ/ডিজিটাল)</span>
              <span className="font-bold text-emerald-800 text-sm font-mono mt-0.5 block">
                <MoneyText amount={periodSummary.totalPaid} />
              </span>
            </div>
            <div className="p-2.5 bg-[var(--amber-soft)]/60 rounded border border-[var(--amber-soft)]">
              <span className="text-xs text-[var(--amber)] block font-medium">বাকি / ক্রেডিট (Due)</span>
              <span className="font-bold text-amber-800 text-sm font-mono mt-0.5 block">
                <MoneyText amount={periodSummary.totalDue} />
              </span>
            </div>
            <div className="p-2.5 bg-[var(--well)] rounded border border-[var(--rule)]">
              <span className="text-xs text-[var(--ink-3)] block font-medium">মোট ইনভয়েস</span>
              <span className="font-bold text-[var(--ink)] text-sm font-mono mt-0.5 block">
                {toBnDigits(totalCount || 0)} টি
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Search & Status Filter Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[var(--sheet)] p-3.5 border border-[var(--rule)] rounded-md">
        <div className="flex flex-1 items-center gap-2">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={language === "bn" ? "ইনভয়েস বা কাস্টমার খুঁজুন (Enter)..." : "Search by invoice # or customer (Enter)..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--well)] border border-[var(--rule)] rounded focus:bg-[var(--sheet)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </form>

          <select
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="text-xs px-2.5 py-1.5 bg-[var(--well)] border border-[var(--rule)] rounded text-[var(--ink-2)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] font-medium"
          >
            <option value="all">{language === "bn" ? "সকল বিক্রয় অবস্থা" : "All Invoices"}</option>
            <option value="paid">{language === "bn" ? "পরিশোধিত" : "Fully Paid"}</option>
            <option value="due">{language === "bn" ? "বাকি / ক্রেডিট" : "Due / Credit"}</option>
            <option value="void">{language === "bn" ? "বাতিলকৃত" : "Voided"}</option>
          </select>
        </div>
      </div>

      {/* Invoices Table (Desktop) / Stacked Cards (Mobile) */}
      <div className="space-y-3">
        <ResponsiveDataTable
          loading={isPending}
          rows={paginatedSales}
          onRowClick={(s) => setSelectedSale(s)}
          emptyText={
            language === "bn"
              ? "কোন বিক্রয় পাওয়া যায়নি।"
              : "No sales invoices recorded yet."
          }
          columns={[
            {
              header: t("invoiceNo"),
              className: "font-mono font-bold text-terra",
              accessor: (s) => (language === "bn" ? toBnDigits(s.invoiceNo) : s.invoiceNo),
            },
            {
              header: t("date"),
              accessor: (s) => <DateTimeText date={s.createdAt} lang={language} />,
            },
            {
              header: t("customer"),
              className: "font-medium text-foreground",
              accessor: (s) => s.customerName,
            },
            {
              header: t("total"),
              headerClassName: "text-right",
              className: "text-right font-bold text-foreground",
              accessor: (s) => <MoneyText amount={s.total} lang={language} />,
            },
            {
              header: t("paid"),
              headerClassName: "text-right",
              className: "text-right font-semibold text-muted-foreground",
              accessor: (s) => <MoneyText amount={s.paid} lang={language} />,
            },
            {
              header: t("due"),
              headerClassName: "text-right",
              className: "text-right font-bold",
              accessor: (s) =>
                s.due > 0 ? (
                  <MoneyText amount={s.due} className="text-warning" lang={language} />
                ) : (
                  <span className="text-muted-foreground font-normal">
                    {language === "bn" ? "৳ ০.০০" : "৳ 0.00"}
                  </span>
                ),
            },
            {
              header: t("status"),
              headerClassName: "text-center",
              className: "text-center",
              accessor: (s) =>
                s.status === "VOID" ? (
                  <StatusBadge type="void" />
                ) : s.due > 0 ? (
                  <StatusBadge type="due" />
                ) : (
                  <StatusBadge type="completed" />
                ),
            },
            {
              header: t("actions"),
              headerClassName: "text-right",
              className: "text-right",
              accessor: (s) => (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedSale(s);
                  }}
                  className="px-2.5 py-1 text-xs text-primary underline underline-offset-2 hover:opacity-80 rounded font-semibold"
                >
                  {language === "bn" ? "রশিদ দেখুন" : "View"}
                </button>
              ),
            },
          ]}
          mobileLayout={(s) => (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-foreground">
                  {language === "bn" ? toBnDigits(s.invoiceNo) : s.invoiceNo}
                </span>
                <span className="text-xs text-muted-foreground">
                  <DateTimeText date={s.createdAt} lang={language} />
                </span>
              </div>
              <div className="text-sm font-medium text-muted-foreground">
                {s.customerName}
              </div>
              <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-bold text-foreground tabular-nums">
                    <MoneyText amount={s.total} lang={language} />
                  </span>
                  {s.due > 0 && (
                    <span className="text-xs font-semibold text-warning">
                      ({language === "bn" ? "বাকি" : "Due"}: <MoneyText amount={s.due} lang={language} />)
                    </span>
                  )}
                </div>
                {s.status === "VOID" ? (
                  <StatusBadge type="void" />
                ) : s.due > 0 ? (
                  <StatusBadge type="due" />
                ) : (
                  <StatusBadge type="completed" />
                )}
              </div>
            </div>
          )}
        />

        {totalItemsCount > 0 && (
          <div className="bg-surface border border-border rounded-card overflow-hidden shadow-card">
            <Pagination
              currentPage={activePage}
              totalItems={totalItemsCount}
              pageSize={pageSize}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          </div>
        )}
      </div>

      {/* Sale Detail & Printable Invoice Modal */}
      {selectedSale && (
        <Dialog.Root
          open={Boolean(selectedSale)}
          onOpenChange={(open) => {
            if (!open) {
              setSelectedSale(null);
              setIsEditingInvoice(false);
              setEditError(null);
              setEditSuccess(null);
            }
          }}
        >
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-slate-900/50 z-50 animate-in fade-in" />
            <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl bg-[var(--sheet)] rounded-lg p-5 shadow-2xl border border-[var(--rule)] z-50 animate-in zoom-in-95 focus:outline-none max-h-[92vh] overflow-y-auto">
              {/* Header Dialog Controls */}
              <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)] print:hidden">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-[var(--accent-soft)] text-[var(--accent)] rounded-md">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div>
                    <Dialog.Title className="text-sm font-bold text-[var(--ink)]">
                      {invoiceLang === "bn" ? "ইনভয়েস:" : "Invoice:"}{" "}
                      <span className="font-mono text-[var(--accent)]">{selectedSale.invoiceNo}</span>
                    </Dialog.Title>
                    <Dialog.Description className="text-xs text-[var(--ink-3)]">
                      {selectedSale.customerName} • <DateTimeText date={selectedSale.createdAt} />
                    </Dialog.Description>
                  </div>
                </div>
                <Dialog.Close asChild>
                  <button className="text-[var(--ink-3)] hover:text-[var(--ink-2)] p-1 rounded hover:bg-[var(--well)]">
                    <X className="w-4 h-4" />
                  </button>
                </Dialog.Close>
              </div>

              {/* Admin Toolbar: Language and Edit Controls (Hidden when printing) */}
              <div className="my-3 p-2.5 bg-[var(--well)] border border-[var(--rule)] rounded-lg text-xs print:hidden space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Language Switcher (Bangla default) */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[var(--ink-3)]">
                      {invoiceLang === "bn" ? "রসিদের ভাষা:" : "Receipt Language:"}
                    </span>
                    <div className="inline-flex rounded-md border border-[var(--rule)] p-0.5 bg-[var(--sheet)]">
                      <button
                        type="button"
                        onClick={() => setInvoiceLang("bn")}
                        className={cn(
                          "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                          invoiceLang === "bn"
                            ? "bg-rose-600 text-white shadow-2xs"
                            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                        )}
                      >
                        বাংলা (ডিফল্ট)
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvoiceLang("en")}
                        className={cn(
                          "px-2.5 py-1 text-xs font-bold rounded transition-colors",
                          invoiceLang === "en"
                            ? "bg-[var(--accent)] text-white shadow-2xs"
                            : "text-[var(--ink-2)] hover:text-[var(--ink)]"
                        )}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  {/* Admin Change / Edit Button */}
                  {selectedSale.status === "COMPLETED" && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !isEditingInvoice;
                        setIsEditingInvoice(next);
                        if (next) {
                          setEditCustomerName(selectedSale.customerName);
                          setEditDiscount(selectedSale.discount.toString());
                          setEditPaid(selectedSale.paid.toString());
                          setEditError(null);
                          setEditSuccess(null);
                        }
                      }}
                      className={cn(
                        "px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors",
                        isEditingInvoice
                          ? "bg-amber-100 text-amber-900 border border-amber-300"
                          : "bg-[var(--sheet)] border border-[var(--rule-strong)] hover:bg-[var(--well)] text-[var(--ink)]"
                      )}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>
                        {isEditingInvoice
                          ? invoiceLang === "bn" ? "এডিট বন্ধ" : "Close Edit"
                          : invoiceLang === "bn" ? "ইনভয়েস পরিবর্তন / এডিট" : "Edit Invoice"}
                      </span>
                    </button>
                  )}
                </div>

                {/* Edit Success Notification */}
                {editSuccess && (
                  <div className="p-2 bg-[var(--green-soft)] border border-[var(--green-soft)] text-emerald-800 rounded text-xs flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-[var(--green)]" />
                    <span>{editSuccess}</span>
                  </div>
                )}
              </div>

              {/* Admin Edit Form (Displayed when editing invoice) */}
              {isEditingInvoice && (
                <form
                  onSubmit={handleSaveInvoiceEdit}
                  className="p-4 bg-[var(--amber-soft)]/80 border border-[var(--amber-soft)] rounded-lg text-xs space-y-3 print:hidden mb-3 animate-in fade-in"
                >
                  <div className="flex items-center justify-between font-bold text-amber-900">
                    <span className="flex items-center gap-1.5">
                      <Edit3 className="w-4 h-4 text-[var(--amber)]" />
                      <span>{invoiceLang === "bn" ? "ইনভয়েসের তথ্য পরিবর্তন" : "Change Invoice Details"}</span>
                    </span>
                    <span className="text-xs font-normal text-[var(--amber)]">
                      {invoiceLang === "bn" ? "অ্যাডমিন অনুমতি" : "Admin Permission"}
                    </span>
                  </div>

                  {editError && (
                    <div className="p-2 bg-[var(--red-soft)] border border-[var(--red-soft)] text-[var(--red)] rounded text-xs">
                      {editError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[var(--ink-2)] font-semibold mb-1">
                        {invoiceLang === "bn" ? "কাস্টমারের নাম" : "Customer Name"}
                      </label>
                      <input
                        type="text"
                        value={editCustomerName}
                        onChange={(e) => setEditCustomerName(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] rounded text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                        placeholder="e.g. জনাব রহিম"
                      />
                    </div>

                    <div>
                      <label className="block text-[var(--ink-2)] font-semibold mb-1">
                        {invoiceLang === "bn" ? "মূল্যছাড় ৳ (Discount)" : "Discount (৳)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={editDiscount}
                        onChange={(e) => setEditDiscount(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] rounded text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-[var(--ink-2)] font-semibold mb-1">
                        {invoiceLang === "bn" ? "পরিশোধিত ৳ (Paid Amount)" : "Paid Amount (৳)"}
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={editPaid}
                        onChange={(e) => setEditPaid(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-[var(--sheet)] border border-[var(--rule-strong)] rounded text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] font-mono"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--amber-soft)]">
                    <button
                      type="button"
                      onClick={() => setIsEditingInvoice(false)}
                      className="px-3 py-1.5 border border-[var(--rule-strong)] bg-[var(--sheet)] hover:bg-[var(--well)] rounded text-[var(--ink-2)] font-medium"
                    >
                      {invoiceLang === "bn" ? "বাতিল" : "Cancel"}
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingEdit}
                      className="px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-bold transition-colors disabled:opacity-50"
                    >
                      {isSavingEdit
                        ? invoiceLang === "bn" ? "সংরক্ষণ হচ্ছে..." : "Saving..."
                        : invoiceLang === "bn" ? "পরিবর্তন সংরক্ষণ করুন" : "Save Changes"}
                    </button>
                  </div>
                </form>
              )}

              {/* Printable Thermal Receipt Paper Container */}
              <div
                id="invoice-printable"
                className="my-3 max-w-[78mm] mx-auto p-4 bg-[var(--sheet)] border border-dashed border-[var(--rule-strong)] rounded text-[var(--ink)] font-mono text-sm select-text box-border"
              >
                {/* Shop Official Branding Header */}
                <div className="text-center pb-2 border-b border-dashed border-[var(--rule-strong)]">
                  <h2 className="font-bold text-base text-[var(--ink)]">
                    {activeShop.name}
                  </h2>
                  {activeShop.address && (
                    <p className="text-xs text-[var(--ink-2)] mt-0.5">{activeShop.address}</p>
                  )}
                  {activeShop.phone && (
                    <p className="text-xs text-[var(--ink-2)] font-mono">
                      {invoiceLang === "bn" ? "মোবাইল: " : "Phone: "}
                      {invoiceLang === "bn" ? toBnDigits(activeShop.phone) : activeShop.phone}
                    </p>
                  )}
                  {activeShop.vatNumber && (
                    <p className="text-xs text-[var(--ink-3)] font-mono">
                      {invoiceLang === "bn" ? toBnDigits(activeShop.vatNumber) : activeShop.vatNumber}
                    </p>
                  )}
                  <div className="mt-1 pt-1 border-t border-dotted border-[var(--rule)] flex justify-between items-center text-xs text-[var(--ink-2)]">
                    <span className="font-semibold font-mono">
                      {invoiceLang === "bn" ? toBnDigits(selectedSale.invoiceNo) : selectedSale.invoiceNo}
                    </span>
                    <span>{formatDhakaDate(selectedSale.createdAt, true, invoiceLang)}</span>
                  </div>
                </div>

                {/* Customer Info if applicable */}
                <div className="py-1.5 text-xs sm:text-sm border-b border-dashed border-[var(--rule-strong)] flex justify-between">
                  <span className="text-[var(--ink-3)]">{invoiceLang === "bn" ? "ক্রেতার নাম:" : "Customer:"}</span>
                  <span className="font-semibold">
                    {selectedSale.customerName || (invoiceLang === "bn" ? "খুচরা ক্রেতা" : "Walk-in Customer")}
                  </span>
                </div>

                {/* Line Items */}
                <div className="py-2 border-b border-dashed border-[var(--rule-strong)] space-y-1.5">
                  <div className="flex justify-between font-bold text-xs text-[var(--ink-2)]">
                    <span>{invoiceLang === "bn" ? "আইটেম" : "Item"}</span>
                    <span>{invoiceLang === "bn" ? "পরিমাণ x দর" : "Qty x Rate"}</span>
                    <span>{invoiceLang === "bn" ? "মোট" : "Total"}</span>
                  </div>
                  {selectedSale.items.map((it) => (
                    <div key={it.id} className="flex justify-between items-baseline text-xs sm:text-sm">
                      <div className="truncate max-w-[130px] font-sans">
                        {it.productName}
                      </div>
                      <div className="text-xs text-[var(--ink-2)] font-mono">
                        {invoiceLang === "bn" ? toBnDigits(it.quantity) : it.quantity} x {formatMoney(it.unitPrice, invoiceLang)}
                      </div>
                      <div className="font-semibold font-mono">{formatMoney(it.lineTotal, invoiceLang)}</div>
                    </div>
                  ))}
                </div>

                {/* Calculation Breakdown */}
                <div className="py-2 border-b border-dashed border-[var(--rule-strong)] space-y-1 text-xs sm:text-sm">
                  <div className="flex justify-between text-[var(--ink-2)]">
                    <span>{invoiceLang === "bn" ? "উপমোট (সাবটোটাল):" : "Subtotal:"}</span>
                    <span className="font-mono">{formatMoney(selectedSale.subtotal, invoiceLang)}</span>
                  </div>
                  {selectedSale.discount > 0 && (
                    <div className="flex justify-between text-[var(--green)] font-medium">
                      <span>{invoiceLang === "bn" ? "মূল্যছাড় (-):" : "Discount (-):"}</span>
                      <span className="font-mono">-{formatMoney(selectedSale.discount, invoiceLang)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-[var(--ink)] text-sm sm:text-base pt-1 border-t border-[var(--rule)]">
                    <span>{invoiceLang === "bn" ? "সর্বমোট বিল:" : "Total Amount:"}</span>
                    <span className="font-mono font-bold text-[var(--ink)]">{formatMoney(selectedSale.total, invoiceLang)}</span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-2)]">
                    <span>{invoiceLang === "bn" ? "পরিশোধিত টাকা:" : "Paid:"}</span>
                    <span className="font-mono font-semibold">{formatMoney(selectedSale.paid, invoiceLang)}</span>
                  </div>
                  {selectedSale.due > 0 && (
                    <div className="flex justify-between font-bold text-[var(--amber)]">
                      <span>{invoiceLang === "bn" ? "বাকি টাকা:" : "Due Balance:"}</span>
                      <span className="font-mono">{formatMoney(selectedSale.due, invoiceLang)}</span>
                    </div>
                  )}
                </div>

                {/* Receipt Footer Message */}
                <div className="pt-2 text-center text-xs text-[var(--ink-2)]">
                  <p>{activeShop.receiptFooter || "স্বাদে ও ঐতিহ্যে অনন্য • ধন্যবাদ আবার আসবেন!"}</p>
                </div>
              </div>

              {/* Actions Footer (Hidden when printing) */}
              <div className="flex items-center justify-between pt-3 border-t border-[var(--rule)] print:hidden">
                {selectedSale.status === "COMPLETED" ? (
                  <button
                    onClick={() => setVoidConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--red)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] px-2.5 py-1.5 rounded transition-colors"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    {invoiceLang === "bn" ? "বিক্রয় বাতিল করুন" : "Void Sale"}
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[var(--accent)] hover:opacity-90 text-white rounded text-xs font-bold transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{invoiceLang === "bn" ? "রশিদ প্রিন্ট (Thermal)" : "Print Thermal Receipt"}</span>
                  </button>

                  {selectedSale.status === "COMPLETED" && selectedSale.due > 0 && (
                    <button
                      onClick={() => {
                        setCollectAmount(selectedSale.due.toString());
                        setCollectModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[var(--accent)] hover:opacity-90 text-white rounded text-xs font-semibold transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {invoiceLang === "bn" ? "বাকি আদায় করুন" : "Collect Payment"}
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setSelectedSale(null);
                      setIsEditingInvoice(false);
                      setEditError(null);
                      setEditSuccess(null);
                    }}
                    className="px-3 py-2 border border-[var(--rule)] rounded text-xs font-medium text-[var(--ink-2)] hover:bg-[var(--well)]"
                  >
                    {invoiceLang === "bn" ? "বন্ধ করুন" : "Close"}
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {/* Collect Payment Modal */}
      {selectedSale && (
        <Dialog.Root open={collectModalOpen} onOpenChange={setCollectModalOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-slate-900/50 z-50 animate-in fade-in" />
            <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-sm bg-[var(--sheet)] rounded-lg p-6 shadow-2xl border border-[var(--rule)] z-50 animate-in zoom-in-95 focus:outline-none">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)]">
                <Dialog.Title className="text-base font-semibold text-[var(--ink)]">
                  Collect Due Payment
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button className="text-[var(--ink-3)] hover:text-[var(--ink-2)] p-1">
                    <X className="w-4 h-4" />
                  </button>
                </Dialog.Close>
              </div>

              {collectError && (
                <div className="mt-3 p-2.5 bg-[var(--red-soft)] border border-[var(--red-soft)] rounded text-xs text-[var(--red)]">
                  {collectError}
                </div>
              )}

              <form onSubmit={handleCollectPayment} className="mt-4 space-y-3 text-xs">
                <div>
                  <label className="font-medium text-[var(--ink-2)] block mb-1">
                    Payment Amount (৳) — Max Due: {formatMoney(selectedSale.due)}
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    max={selectedSale.due}
                    step="0.01"
                    value={collectAmount}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--well)] border border-[var(--rule)] rounded focus:bg-[var(--sheet)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)] font-bold tabular-nums"
                  />
                </div>

                <div>
                  <label className="font-medium text-[var(--ink-2)] block mb-1">
                    Deposit To Account
                  </label>
                  <select
                    value={collectAccountId}
                    onChange={(e) => setCollectAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-[var(--well)] border border-[var(--rule)] rounded focus:bg-[var(--sheet)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-[var(--rule)]">
                  <button
                    type="button"
                    onClick={() => setCollectModalOpen(false)}
                    className="px-3 py-1.5 border border-[var(--rule)] rounded text-xs text-[var(--ink-2)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isCollecting}
                    className="px-4 py-1.5 bg-[var(--accent)] hover:opacity-90 text-white rounded text-xs font-semibold disabled:opacity-50"
                  >
                    {isCollecting ? "Posting..." : "Confirm Payment"}
                  </button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}

      {/* Void Confirmation Modal */}
      <ConfirmDialog
        open={voidConfirmOpen}
        onOpenChange={setVoidConfirmOpen}
        title="Void Sale Confirmation"
        description={`Are you sure you want to void invoice ${selectedSale?.invoiceNo}? This will atomically restore all sold items back to inventory at their snapshot cost and reverse linked payment transactions.`}
        confirmLabel="Void Sale & Restore Stock"
        variant="danger"
        isLoading={isVoiding}
        onConfirm={handleVoidSale}
      />
    </div>
  );
};
