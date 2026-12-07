"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Search,
  X,
  Plus,
  Minus,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Receipt,
  CreditCard,
  Banknote,
  Smartphone,
  ChevronDown,
  Trash2,
  Box,
} from "lucide-react";
import { useCartStore } from "@/stores/cart";
import { useHydratedLanguage } from "@/stores/language";
import { formatMoney } from "@/components/shared/MoneyText";
import { toBnDigits } from "@/lib/bangla-numbers";
import { PosReceiptModal, type ReceiptData } from "./PosReceiptModal";
import { createSaleAction } from "@/actions/sales";
import { cn } from "@/lib/utils";

interface PosProduct {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  sellingPrice: number;
  stockQty: number;
  unit: string;
  categoryName: string;
  categoryId: string | null;
}

interface PosAccount {
  id: string;
  name: string;
  type: string;
}

interface PosCategory {
  id: string;
  name: string;
}

export interface PackagingBoxItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  stockQty: number;
  avgCost?: number;
}

interface PosTerminalProps {
  products: PosProduct[];
  accounts: PosAccount[];
  categories: PosCategory[];
  packagingBoxes?: PackagingBoxItem[];
  shopProfile?: {
    name: string;
    address?: string | null;
    phone?: string | null;
    vatNumber?: string | null;
    receiptFooter?: string | null;
  };
  sessionStatus?: {
    isOpen: boolean;
    id?: string;
    openedAt?: string;
    businessDate?: string;
    openedByName?: string;
  };
}

const btn =
  "w-9 h-9 sm:w-8 sm:h-8 grid place-items-center rounded-lg border border-[var(--rule-strong)] bg-[var(--sheet-solid)] text-[var(--ink-2)] hover:bg-[var(--hover)] disabled:opacity-40 transition-colors";

function Stepper({
  shown,
  qty,
  max,
  label,
  onChange,
}: {
  shown: string;
  qty: number;
  max: number;
  label: string;
  onChange: (q: number) => void;
}) {
  return (
    <div className="flex items-center shrink-0 gap-1">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        className={btn}
        onClick={() => onChange(qty - 1)}
      >
        <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
      </button>
      <span className="w-8 text-center tabular-nums font-bold text-xs text-[var(--ink)]">
        {shown}
      </span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        className={btn}
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
      >
        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
      </button>
    </div>
  );
}

function QuantityControl({
  qty,
  max,
  unit,
  label,
  onChange,
  bn,
}: {
  qty: number;
  max: number;
  unit?: string;
  label: string;
  onChange: (q: number) => void;
  bn: boolean;
}) {
  const isKg = unit === "kg";

  const handleDec = () => {
    if (isKg) {
      if (qty <= 0.25) {
        onChange(0);
      } else {
        const next = Math.round((qty - 0.25) * 1000) / 1000;
        onChange(next);
      }
    } else {
      onChange(qty - 1);
    }
  };

  const handleInc = () => {
    if (isKg) {
      const next = Math.min(max, Math.round((qty + 0.25) * 1000) / 1000);
      onChange(next);
    } else {
      onChange(Math.min(max, qty + 1));
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    if (text === "") {
      onChange(0);
      return;
    }
    const val = parseFloat(text);
    if (!isNaN(val) && val >= 0) {
      onChange(Math.min(max, Math.round(val * 1000) / 1000));
    }
  };

  return (
    <div className="flex items-center shrink-0 gap-1">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        className={btn}
        onClick={handleDec}
        title={
          isKg
            ? bn
              ? "০.২৫ কেজি কমান"
              : "Decrease 0.25 kg"
            : bn
            ? "১ পিস কমান"
            : "Decrease 1"
        }
      >
        <Minus className="w-3.5 h-3.5 stroke-[2.5]" />
      </button>

      <div className="relative">
        <input
          type="number"
          step={isKg ? "0.01" : "1"}
          min="0"
          max={max}
          value={qty === 0 ? "" : qty}
          onChange={handleInputChange}
          placeholder="0"
          className="w-12 h-9 sm:h-8 text-center font-bold text-[var(--ink)] bg-[var(--well)] border border-[var(--rule-strong)] rounded-lg focus:bg-[var(--sheet-solid)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] tabular-nums text-xs transition-all"
          title={
            isKg
              ? bn
                ? "ওজন লিখুন (যেমন: 0.5)"
                : "Enter weight in kg"
              : bn
              ? "সংখ্যা লিখুন"
              : "Enter quantity"
          }
        />
      </div>

      <button
        type="button"
        aria-label={`Increase ${label}`}
        className={btn}
        disabled={qty >= max}
        onClick={handleInc}
        title={
          isKg
            ? bn
              ? "০.২৫ কেজি বাড়ান"
              : "Increase 0.25 kg"
            : bn
            ? "১ পিস বাড়ান"
            : "Increase 1"
        }
      >
        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
      </button>
    </div>
  );
}

const inputClass =
  "w-full h-10 sm:h-8 px-2.5 text-xs bg-[var(--well)] border border-[var(--rule-strong)] rounded-lg text-[var(--ink)] focus:bg-[var(--sheet-solid)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] tabular-nums transition-all";

export const PosTerminal: React.FC<PosTerminalProps> = ({
  products,
  accounts,
  categories,
  packagingBoxes = [],
  shopProfile,
  sessionStatus,
}) => {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [boxes, setBoxes] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const { t, language } = useHydratedLanguage();
  const bn = language === "bn";
  const searchRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<string | null>(null);

  const paymentAccounts = useMemo(
    () => accounts.filter((a) => a.type === "CASH" || a.type === "BANK" || a.type === "MOBILE"),
    [accounts]
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string>(() => {
    const defaultAcc = paymentAccounts.find((a) => a.type === "CASH") ?? paymentAccounts[0] ?? accounts[0];
    return defaultAcc?.id ?? "";
  });

  const {
    items,
    discount,
    paid,
    paymentMethod,
    customerName,
    addItem,
    removeItem,
    updateQuantity,
    setDiscount,
    setPaid,
    setPaymentMethod,
    setCustomerName,
    clearCart,
    subtotal,
    total,
    due,
    change,
  } = useCartStore();

  const num = (v: number) => (bn ? toBnDigits(v) : String(v));
  const money = (v: number) => formatMoney(v, language);

  const formatQtyWithUnit = (quantity: number, unit: string) => {
    if (unit === "kg") {
      if (quantity === 0.25) return bn ? "২৫০ গ্রাম (১ পোয়া)" : "250g (0.25kg)";
      if (quantity === 0.5) return bn ? "৫০০ গ্রাম (আধা কেজি)" : "500g (0.5kg)";
      if (quantity === 0.75) return bn ? "৭৫০ গ্রাম" : "750g (0.75kg)";
      return bn ? `${toBnDigits(quantity)} কেজি` : `${quantity} kg`;
    }
    if (unit === "pot") {
      return bn ? `${toBnDigits(quantity)} হাঁড়ি` : `${quantity} pot`;
    }
    return bn ? `${toBnDigits(quantity)} পিস` : `${quantity} pcs`;
  };

  const boxCount = Object.values(boxes).reduce((s, q) => s + q, 0);
  const itemCount = items.reduce((s, i) => s + i.quantity, 0) + boxCount;
  const qtyOf = (id: string) => items.find((i) => i.productId === id)?.quantity ?? 0;

  const signature = JSON.stringify([
    items.map((i) => [i.productId, i.quantity, i.unitPrice]),
    discount,
    paid,
    paymentMethod,
    boxes,
  ]);
  useEffect(() => {
    keyRef.current = null;
    setError(null);
  }, [signature]);

  const autoAssignBoxes = useCallback(() => {
    if (packagingBoxes.length === 0) return;
    const box1kg = packagingBoxes.find(
      (b) => b.sku.includes("1KG") || b.name.includes("1kg") || b.name.includes("১ কেজি")
    );
    const box500g = packagingBoxes.find(
      (b) => b.sku.includes("500G") || b.name.includes("0.5kg") || b.name.includes("আধা কেজি")
    );
    const kg = items.reduce((s, it) => (it.unit === "kg" ? s + it.quantity : s), 0);
    const next: Record<string, number> = {};
    if (kg > 0) {
      const whole = Math.floor(kg),
        rest = kg - whole;
      if (box1kg && whole > 0) next[box1kg.id] = whole;
      if (rest > 0) {
        if (box500g) next[box500g.id] = (next[box500g.id] || 0) + (rest <= 0.5 ? 1 : 2);
        else if (box1kg) next[box1kg.id] = (next[box1kg.id] || 0) + 1;
      }
    }
    setBoxes(next);
  }, [items, packagingBoxes]);

  const prevCount = useRef(items.length);
  useEffect(() => {
    if (items.length > 0 && prevCount.current === 0) autoAssignBoxes();
    else if (items.length === 0) setBoxes({});
    prevCount.current = items.length;
  }, [items.length, autoAssignBoxes]);

  const setBoxQty = (id: string, qty: number) =>
    setBoxes((prev) => {
      const next = { ...prev };
      if (qty <= 0) delete next[id];
      else next[id] = qty;
      return next;
    });

  const accountId = useCallback((): string | undefined => {
    return selectedAccountId || paymentAccounts[0]?.id || accounts[0]?.id;
  }, [selectedAccountId, paymentAccounts, accounts]);

  const checkout = useCallback(async () => {
    if (items.length === 0 || submitting) return;
    setError(null);
    const net = total();
    const tendered = paid !== null ? paid : net;
    const billPaid = Math.max(0, Math.min(tendered, net));
    const accId = accountId();
    if (billPaid > 0 && !accId) {
      setError("No payment account is set up for this method.");
      return;
    }

    setSubmitting(true);
    if (!keyRef.current)
      keyRef.current = `pos-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`;
    try {
      const boxLines = Object.entries(boxes).filter(([, q]) => q > 0);
      const res = await createSaleAction({
        idempotencyKey: keyRef.current,
        items: [
          ...items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice })),
          ...boxLines.map(([productId, quantity]) => ({ productId, quantity, unitPrice: 0 })),
        ],
        discount,
        paid: billPaid,
        accountId: accId,
        customerName: customerName.trim() || undefined,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }

      setReceipt({
        invoiceNo: res.sale.invoiceNo,
        customerName: customerName.trim() || undefined,
        items: [
          ...items.map((i) => ({
            name: i.name,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            lineTotal: i.quantity * i.unitPrice,
          })),
          ...boxLines.map(([id, quantity]) => ({
            name: `${packagingBoxes.find((b) => b.id === id)?.name ?? "Box"} (${bn ? "প্যাকেজিং বক্স • ফ্রি" : "Packaging box • free"})`,
            quantity,
            unitPrice: 0,
            lineTotal: 0,
          })),
        ],
        subtotal: subtotal(),
        discount,
        total: net,
        paid: tendered,
        due: due(),
        change: change(),
        accountName: accounts.find((a) => a.id === accId)?.name ?? paymentMethod,
        date: new Date(),
      });
      keyRef.current = null;
      clearCart();
      setBoxes({});
      setSheetOpen(false);
    } catch (e: any) {
      setError(e?.message || "Could not complete the sale. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }, [
    items,
    boxes,
    packagingBoxes,
    submitting,
    total,
    paid,
    accountId,
    discount,
    customerName,
    accounts,
    subtotal,
    due,
    change,
    clearCart,
    paymentMethod,
    bn,
  ]);

  const checkoutRef = useRef(checkout);
  useEffect(() => {
    checkoutRef.current = checkout;
  }, [checkout]);

  useEffect(() => {
    if (window.innerWidth >= 1024) searchRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F9") {
        e.preventDefault();
        checkoutRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const q = search.trim().toLowerCase();
  const visible = products.filter(
    (p) =>
      (category === "all" || p.categoryId === category) &&
      (!q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q))
  );

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setSearch("");
      return;
    }
    if (e.key !== "Enter" || !q) return;
    e.preventDefault();
    const hit =
      products.find((p) => p.barcode?.toLowerCase() === q || p.sku.toLowerCase() === q) ??
      (visible.length === 1 ? visible[0] : undefined);
    if (!hit) return;
    if (hit.stockQty <= 0) {
      setError(`${hit.name} is out of stock.`);
      return;
    }
    addItem(hit);
    setSearch("");
  };

  const stockBadge = (p: PosProduct) => {
    if (p.stockQty <= 0) {
      return (
        <span className="text-xs font-bold text-[var(--red)] bg-[var(--red-soft)] px-1.5 py-0.5 rounded">
          {bn ? "স্টক শেষ" : "Out of stock"}
        </span>
      );
    }
    if (p.stockQty <= 5) {
      return (
        <span className="text-xs font-bold text-[var(--amber)] bg-[var(--amber-soft)] px-1.5 py-0.5 rounded tabular-nums">
          {bn ? `${toBnDigits(p.stockQty)} বাকি` : `${p.stockQty} left`}
        </span>
      );
    }
    return (
      <span className="text-xs font-semibold text-[var(--ink-3)] tabular-nums">
        {bn ? `${toBnDigits(p.stockQty)} স্টকে` : `${p.stockQty} in stock`}
      </span>
    );
  };

  const tot = total();
  const quickCash = Array.from(new Set([50, 100, 500, 1000].map((s) => Math.ceil(tot / s) * s)))
    .filter((v) => v > tot)
    .slice(0, 3);

  const header = (inSheet: boolean) => (
    <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--rule)] bg-[var(--sheet)] shrink-0">
      <div className="flex items-center gap-2">
        <Receipt className="w-4 h-4 text-[var(--accent)]" />
        {inSheet ? (
          <Dialog.Title className="text-sm font-bold text-[var(--ink)]">{t("currentOrder")}</Dialog.Title>
        ) : (
          <h2 className="text-sm font-bold text-[var(--ink)]">{t("currentOrder")}</h2>
        )}
        <span className="text-xs font-bold px-2 py-0.5 bg-[var(--accent-soft)] text-[var(--accent)] rounded-full tabular-nums">
          {num(itemCount)}
        </span>
      </div>
      <div className="flex items-center gap-1">
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              clearCart();
              setBoxes({});
            }}
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--red)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] px-2 py-1 rounded-md transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t("clearCart")}</span>
          </button>
        )}
        {inSheet && (
          <Dialog.Close aria-label="Close" className="w-9 h-9 grid place-items-center text-[var(--ink-3)] hover:text-[var(--ink-2)] rounded-md">
            <X className="w-5 h-5" />
          </Dialog.Close>
        )}
      </div>
    </div>
  );

  const cartBody = (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg)]">
      {error && (
        <div role="alert" className="mx-3 mt-2 p-2.5 flex gap-2 text-xs text-rose-800 dark:text-rose-200 bg-rose-500/10 border border-rose-500/30 rounded-lg">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[var(--red)]" />
          <span>{error}</span>
        </div>
      )}

      {/* Cart Items List (takes majority of vertical space) */}
      <ul className="flex-1 min-h-0 overflow-y-auto px-3 py-1.5 space-y-1.5">
        {items.length === 0 && (
          <li className="py-16 text-center space-y-2">
            <div className="w-11 h-11 mx-auto rounded-full bg-[var(--well)] flex items-center justify-center text-[var(--ink-3)]">
              <Receipt className="w-5 h-5 stroke-1" />
            </div>
            <p className="text-xs font-bold text-[var(--ink-2)]">{t("emptyCart")}</p>
            <p className="text-xs text-[var(--ink-3)] max-w-xs mx-auto">
              {bn ? "বাম পাশের তালিকা থেকে আইটেম স্পর্শ করুন বা QR স্ক্যান করুন।" : "Scan a QR code or select products to add to the current order."}
            </p>
          </li>
        )}

        {items.map((it) => {
          const isKg = it.unit === "kg";
          return (
            <li key={it.productId} className="py-2 px-2.5 bg-[var(--sheet-solid)] rounded-[var(--r-sm)] border border-[var(--rule)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
                  <span className="text-xs font-bold text-[var(--ink)] truncate">{it.name}</span>
                  <span className="text-xs text-[var(--ink-3)] tabular-nums shrink-0">
                    ({money(it.unitPrice)}/{it.unit})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-[var(--ink)] tabular-nums">
                    {money(it.unitPrice * it.quantity)}
                  </span>
                  <button
                    type="button"
                    aria-label={bn ? `${it.name} সরান` : `Remove ${it.name}`}
                    onClick={() => removeItem(it.productId)}
                    className="p-1 rounded-md text-[var(--ink-3)] hover:text-[var(--red)] hover:bg-rose-500/10 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Stepper & Quick Chips */}
              <div className="flex items-center justify-between gap-2">
                <QuantityControl
                  qty={it.quantity}
                  max={it.stockQty}
                  unit={it.unit}
                  label={it.name}
                  bn={bn}
                  onChange={(n) => (n <= 0 ? removeItem(it.productId) : updateQuantity(it.productId, n))}
                />

                <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none]">
                  {isKg ? (
                    <>
                      {[
                        { val: 0.25, labelBn: "২৫০গ্রা", labelEn: "250g" },
                        { val: 0.5, labelBn: "৫০০গ্রা", labelEn: "500g" },
                        { val: 1, labelBn: "১কেজি", labelEn: "1kg" },
                      ].map((chip) => (
                        <button
                          key={chip.val}
                          type="button"
                          onClick={() => updateQuantity(it.productId, chip.val)}
                          className={cn(
                            "h-8 sm:h-7 px-2 rounded-md text-xs font-semibold transition-colors border shrink-0",
                            it.quantity === chip.val
                              ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                              : "bg-[var(--well)] text-[var(--ink-2)] border-[var(--rule)] hover:bg-[var(--hover)]"
                          )}
                        >
                          {bn ? chip.labelBn : chip.labelEn}
                        </button>
                      ))}
                    </>
                  ) : (
                    <>
                      {[1, 2, 5, 10].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => updateQuantity(it.productId, count)}
                          className={cn(
                            "h-8 sm:h-7 px-2 rounded-md text-xs font-semibold transition-colors border shrink-0",
                            it.quantity === count
                              ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                              : "bg-[var(--well)] text-[var(--ink-2)] border-[var(--rule)] hover:bg-[var(--hover)]"
                          )}
                        >
                          {bn ? `${toBnDigits(count)} পিস` : `${count}`}
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Compact Zero-Scroll Checkout Dock */}
      {items.length > 0 && (
        <div className="shrink-0 max-h-[48vh] overflow-y-auto border-t border-[var(--rule-strong)] p-3 space-y-2 bg-[var(--sheet-solid)]">
          {/* Packaging Boxes Accordion (Compact) */}
          {packagingBoxes.length > 0 && (
            <details className="bg-[var(--well)] border border-[var(--rule)] rounded-lg overflow-hidden text-xs">
              <summary className="h-8 px-2.5 flex items-center justify-between cursor-pointer font-semibold text-[var(--ink-2)] select-none">
                <span className="flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5 text-[var(--ink-3)]" />
                  {bn ? "মিষ্টির বক্স (ফ্রি)" : "Packaging boxes (free)"}
                </span>
                <span className="px-1.5 py-0.5 bg-[var(--sheet-solid)] border border-[var(--rule)] text-[var(--ink)] rounded font-mono text-xs">
                  {num(boxCount)}
                </span>
              </summary>
              <div className="px-2.5 pb-2 pt-1 divide-y divide-[var(--rule)] border-t border-[var(--rule)] bg-[var(--sheet-solid)]">
                {packagingBoxes.map((b) => (
                  <div key={b.id} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink-2)] truncate">{b.name}</span>
                    <Stepper
                      shown={num(boxes[b.id] || 0)}
                      qty={boxes[b.id] || 0}
                      max={b.stockQty}
                      label={b.name}
                      onChange={(n) => setBoxQty(b.id, n)}
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={autoAssignBoxes}
                  className="mt-1.5 text-xs font-bold text-[var(--accent)] hover:underline inline-block"
                >
                  {bn ? "ওজন অনুযায়ী স্বয়ংক্রিয় হিসাব" : "Auto-fill from weights"}
                </button>
              </div>
            </details>
          )}

          {/* Compact 2-Column Discount & Customer Row */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="flex items-center justify-between text-xs text-[var(--ink-3)] mb-0.5">
                <label htmlFor="pos-discount" className="font-semibold text-[var(--ink-2)]">
                  {t("discount")}
                </label>
                <span className="tabular-nums">
                  {t("subtotal")}: <strong className="text-[var(--ink)]">{money(subtotal())}</strong>
                </span>
              </div>
              <input
                id="pos-discount"
                type="number"
                inputMode="decimal"
                min={0}
                max={subtotal()}
                placeholder="0"
                value={discount === 0 ? "" : discount}
                className={cn(inputClass, "text-right font-bold")}
                onChange={(e) =>
                  setDiscount(Math.min(subtotal(), Math.max(0, Number(e.target.value) || 0)))
                }
              />
            </div>

            <div>
              <label htmlFor="pos-customer" className="text-xs font-semibold text-[var(--ink-2)] block mb-0.5">
                {t("customerNameOptional")}
              </label>
              <input
                id="pos-customer"
                type="text"
                value={customerName}
                placeholder={t("walkInCustomer")}
                className={inputClass}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
          </div>

          {/* Payment Method Row */}
          <fieldset>
            <legend className="sr-only">{t("paymentMethod")}</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {paymentAccounts.map((a) => {
                const isSelected = selectedAccountId === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedAccountId(a.id);
                      setPaymentMethod(a.type === "CASH" ? "Cash" : a.type === "MOBILE" ? "bKash" : "Bank");
                    }}
                    className={cn(
                      "h-9 sm:h-8 px-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors truncate",
                      isSelected
                        ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-ink)]"
                        : "bg-[var(--well)] border-[var(--rule)] text-[var(--ink-2)] hover:bg-[var(--hover)]"
                    )}
                  >
                    {a.type === "CASH" && <Banknote className="w-3.5 h-3.5 shrink-0" />}
                    {a.type === "MOBILE" && <Smartphone className="w-3.5 h-3.5 shrink-0" />}
                    {a.type === "BANK" && <CreditCard className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{a.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Received Amount + Inline Quick Cash */}
          <div className="flex items-end gap-2">
            <div className="w-28 shrink-0">
              <label htmlFor="pos-received" className="text-xs font-semibold text-[var(--ink-2)] block mb-0.5">
                {t("amountReceived")}
              </label>
              <input
                id="pos-received"
                type="number"
                inputMode="decimal"
                min={0}
                value={paid ?? ""}
                placeholder={String(tot)}
                className={cn(inputClass, "font-bold text-[var(--ink)]")}
                onChange={(e) =>
                  setPaid(e.target.value === "" ? null : Math.max(0, Number(e.target.value)))
                }
              />
            </div>

            {paymentMethod === "Cash" && (
              <div className="flex-1 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] pb-0.5">
                <button
                  type="button"
                  onClick={() => setPaid(null)}
                  className="h-10 sm:h-8 px-2.5 sm:px-2 text-xs font-semibold rounded-lg border border-[var(--rule)] bg-[var(--well)] hover:bg-[var(--hover)] text-[var(--ink-2)] shrink-0"
                >
                  {bn ? "ঠিক" : "Exact"}
                </button>
                {quickCash.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPaid(v)}
                    className="h-10 sm:h-8 px-2.5 sm:px-2 text-xs font-semibold rounded-lg border border-[var(--rule)] bg-[var(--sheet-solid)] hover:bg-[var(--hover)] text-[var(--ink)] tabular-nums shrink-0"
                  >
                    {num(v)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Change / Due Delta */}
          {(change() > 0 || due() > 0) && (
            <div className="flex items-center justify-between gap-2 text-xs font-bold">
              {change() > 0 && (
                <div className="flex-1 flex justify-between items-center text-[var(--green)] dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
                  <span>{t("changeGiven")}</span>
                  <span className="tabular-nums font-bold">{money(change())}</span>
                </div>
              )}
              {due() > 0 && (
                <div className="flex-1 flex justify-between items-center text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-lg">
                  <span>{t("creditDue")}</span>
                  <span className="tabular-nums font-bold">{money(due())}</span>
                </div>
              )}
            </div>
          )}

          {/* Combined Total & Complete Sale CTA */}
          <button
            type="button"
            onClick={checkout}
            disabled={submitting}
            className="w-full h-11 px-3 rounded-[var(--r-sm)] bg-[var(--accent)] hover:bg-[var(--primary-hover)] text-[var(--accent-ink)] font-bold text-sm flex items-center justify-between gap-2 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? (
              <span className="w-full flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{t("processingSale")}</span>
              </span>
            ) : (
              <>
                <span className="flex items-center gap-1.5 text-xs font-semibold opacity-90">
                  <span>{num(itemCount)} {t("itemCount")}</span>
                  <span>·</span>
                  <span>{t("completeSale")}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-base font-bold tabular-nums">{money(tot)}</span>
                  <kbd className="text-xs font-mono opacity-80 bg-black/20 px-1.5 py-0.5 rounded">
                    F9
                  </kbd>
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[var(--well)]/60">
      {/* Non-blocking Day Status Banner */}
      {!sessionStatus?.isOpen && (
        <div className="px-4 py-2 bg-[var(--amber-soft)] border-b border-[var(--amber-soft)] flex items-center justify-between text-xs text-amber-900 font-medium shrink-0">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--amber)] shrink-0" />
            <span>
              {bn
                ? "আজকের দিনের ট্রেডিং সেশন এখনও খোলা হয়নি — বিক্রয় অব্যাহত থাকবে এবং আজকের সেশনে যুক্ত হবে।"
                : "Day session is not open yet — sales are allowed and will be attributed to today's session."}
            </span>
          </div>
          <Link
            href="/finance?tab=daily"
            className="px-2.5 py-1 bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold rounded transition-colors shrink-0"
          >
            {bn ? "দিন শুরু করুন (Open Day)" : "Open Day"}
          </Link>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Section: Product Browser */}
        <section className="flex-1 min-w-0 flex flex-col">
        {/* Search & Hotkey Header */}
        <div className="p-3 bg-[var(--sheet)] border-b border-[var(--rule)] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchRef}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={onSearchKey}
              placeholder={t("searchProduct")}
              aria-label={t("searchProduct")}
              className={cn(inputClass, "pl-9 pr-14 text-xs")}
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearch("");
                    searchRef.current?.focus();
                  }}
                  className="p-1 text-[var(--ink-3)] hover:text-[var(--ink-2)] rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <span className="hidden sm:inline-block text-xs font-mono text-[var(--ink-3)] bg-[var(--well)] border border-[var(--rule)] px-1.5 py-0.5 rounded font-bold">
                F2
              </span>
            </div>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          className="flex gap-2 p-3 bg-[var(--sheet)] border-b border-[var(--rule)] overflow-x-auto shrink-0 [scrollbar-width:none]"
        >
          {[{ id: "all", name: t("allCategories") }, ...categories].map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cn(
                "h-8 px-3.5 rounded-full text-xs font-bold whitespace-nowrap transition-all",
                category === c.id
                  ? "bg-[var(--accent)] text-white shadow-2xs"
                  : "bg-[var(--well)] text-[var(--ink-2)] hover:bg-[var(--rule)]"
              )}
            >
              {c.name}
            </button>
          ))}
        </div>

        {/* Product Catalog Grid */}
        <ul className="flex-1 overflow-y-auto p-3 pb-24 lg:pb-3 grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 content-start gap-2.5">
          {visible.length === 0 && (
            <li className="py-20 text-center text-[var(--ink-3)] col-span-full">
              {bn ? "কোনো পণ্য পাওয়া যায়নি।" : "No products found."}
            </li>
          )}
          {visible.map((p) => {
            const out = p.stockQty <= 0;
            const qty = qtyOf(p.id);

            return (
              <li
                key={p.id}
                className={cn(
                  "flex items-center gap-3 p-3 bg-[var(--sheet)] border rounded-[var(--r-sm)] transition-all shadow-2xs",
                  qty > 0
                    ? "border-blue-500/40 ring-1 ring-[var(--accent)]/20 bg-[var(--accent-soft)]/20"
                    : "border-[var(--rule)] hover:border-[var(--rule-strong)]"
                )}
              >
                <button
                  type="button"
                  disabled={out}
                  onClick={() => addItem(p)}
                  className="flex-1 min-w-0 text-left disabled:opacity-50 cursor-pointer"
                >
                  <div className="text-xs font-bold text-[var(--ink)] truncate">{p.name}</div>
                  <div className="text-xs text-[var(--ink-3)] mt-0.5 flex items-center gap-1.5">
                    <span className="font-bold text-[var(--ink)] tabular-nums">
                      {money(p.sellingPrice)}
                    </span>
                    <span className="text-xs text-[var(--ink-3)]">/ {p.unit}</span>
                    <span>•</span>
                    {stockBadge(p)}
                  </div>
                </button>

                {qty > 0 ? (
                  <QuantityControl
                    qty={qty}
                    max={p.stockQty}
                    unit={p.unit}
                    label={p.name}
                    bn={bn}
                    onChange={(n) => (n <= 0 ? removeItem(p.id) : updateQuantity(p.id, n))}
                  />
                ) : (
                  <button
                    type="button"
                    disabled={out}
                    aria-label={`Add ${p.name}`}
                    onClick={() => addItem(p)}
                    className={btn}
                  >
                    <Plus className="w-4 h-4 stroke-[2.5]" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Right Section: Register Order Docket (Desktop) */}
      <aside className="hidden lg:flex w-[420px] xl:w-[450px] shrink-0 flex-col bg-[var(--sheet-solid)] border-l border-[var(--rule)]">
        {header(false)}
        {cartBody}
      </aside>

      {/* Mobile Floating Order Pill */}
      {itemCount > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 flex items-center justify-between gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[var(--sheet-solid)] border-t border-[var(--rule)] shadow-2xl">
          <div>
            <div className="text-xs font-bold text-[var(--ink-3)]">
              {num(itemCount)} {t("itemCount")}
            </div>
            <div className="text-base font-bold text-[var(--ink)] tabular-nums">
              {money(tot)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="h-11 px-5 rounded-[var(--r-sm)] bg-[var(--accent)] hover:bg-[var(--primary-hover)] text-[var(--accent-ink)] font-bold text-xs"
          >
            {t("viewCartAndPay")}
          </button>
        </div>
      )}

      {/* Mobile Cart Sheet */}
      <Dialog.Root open={sheetOpen} onOpenChange={setSheetOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed z-50 inset-x-0 bottom-0 top-12 pb-[env(safe-area-inset-bottom)] flex flex-col bg-[var(--sheet-solid)] rounded-t-2xl lg:hidden focus:outline-none shadow-2xl"
          >
            {header(true)}
            {cartBody}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Receipt Modal */}
      <PosReceiptModal
        open={receipt !== null}
        receipt={receipt}
        onNewSale={() => setReceipt(null)}
        shopProfile={shopProfile}
      />
      </div>
    </div>
  );
};