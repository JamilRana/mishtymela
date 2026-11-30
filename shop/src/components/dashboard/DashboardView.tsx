"use client";

import React from "react";
import Link from "next/link";
import {
  Store,
  BarChart3,
  Boxes,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
} from "lucide-react";
import { MoneyText, formatMoney } from "@/components/shared/MoneyText";
import { DateTimeText } from "@/components/shared/DateTimeText";
import { BrambleSalesAreaChart } from "@/components/dashboard/DashboardCharts";
import {
  BrambleStatStrip,
  BrambleGoalRing,
  BrambleStockTube,
  BrambleSwatch,
} from "@/components/shared/BramblePrimitives";
import { useHydratedLanguage } from "@/stores/language";
import { useHydratedRole } from "@/stores/role";
import { toBnDigits } from "@/lib/bangla-numbers";

export interface DashboardViewProps {
  data: {
    kpis: {
      revenue: number;
      grossProfit: number;
      operatingExpenses: number;
      operatingProfit: number;
      stockValue: number;
      receivables: number;
      orders: number;
      cogs: number;
    };
    lowStock: Array<{
      id: string;
      name: string;
      sku: string;
      stockQty: number;
      reorderLevel: number;
    }>;
    salesByDay: Array<{
      day: string;
      revenue: number;
      orders: number;
    }>;
    topProducts: Array<{
      name: string;
      qty: number;
      revenue: number;
    }>;
    expensesByCategory: Array<{
      category: string;
      amount: number;
    }>;
    recentTransactions: Array<{
      id: string;
      type: "INCOME" | "EXPENSE";
      amount: number;
      accountName: string;
      categoryName: string;
      description: string;
      occurredAt: string;
    }>;
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({ data }) => {
  const { language } = useHydratedLanguage();
  const isBn = language === "bn";
  const { activeUserName } = useHydratedRole();
  const { kpis, lowStock, salesByDay, topProducts, recentTransactions } = data;

  // Format today's date in Bangla
  const now = new Date();
  const dateOptions: Intl.DateTimeFormatOptions = {
    weekday: "long",
    day: "numeric",
    month: "long",
  };
  const dateStr = now.toLocaleDateString(isBn ? "bn-BD" : "en-US", dateOptions);

  // Time-based greeting
  const hour = now.getHours();
  const greeting =
    hour < 12
      ? isBn
        ? "শুভ সকাল"
        : "Good morning"
      : hour < 17
      ? isBn
        ? "শুভ অপরাহ্ন"
        : "Good afternoon"
      : isBn
      ? "শুভ সন্ধ্যা"
      : "Good evening";

  // Compute metrics from real data
  const avgOrderValue = kpis.orders > 0 ? Math.round(kpis.revenue / kpis.orders) : 0;
  const last7DaysRevenue = salesByDay.slice(-7).reduce((acc, d) => acc + d.revenue, 0);
  const grossMarginPct = kpis.revenue > 0 ? Math.round((kpis.grossProfit / kpis.revenue) * 100) : 0;
  const sparklineData = salesByDay.slice(-9).map((d) => d.revenue);

  return (
    <div className="space-y-6">
      {/* 1. Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs text-[var(--ink-3)] font-medium tracking-wide">
            {dateStr}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink)] mt-1">
            {greeting}, {activeUserName || (isBn ? "ম্যানেজার" : "Admin")}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--ink-2)] mt-1">
            {isBn ? (
              <>
                আজকে মোট <strong>{toBnDigits(kpis.orders)}</strong>টি অর্ডার,{" "}
                <strong>৳ {toBnDigits(Math.round(kpis.revenue).toLocaleString("en-US"))}</strong> বিক্রয়।{" "}
                <Link href="/orders" className="text-[var(--accent)] font-semibold hover:underline">
                  {toBnDigits(lowStock.length)}টি পণ্যে স্টক সতর্কতা।
                </Link>
              </>
            ) : (
              <>
                {kpis.orders} orders so far today, ৳ {Math.round(kpis.revenue).toLocaleString()} in sales.{" "}
                <Link href="/orders" className="text-[var(--accent)] font-semibold hover:underline">
                  {lowStock.length} items on low stock.
                </Link>
              </>
            )}
          </p>
        </div>

        {/* Quick Action Buttons */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/reports"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--well)] hover:bg-[var(--hover)] border border-[var(--rule)] text-xs font-semibold text-[var(--ink)] transition-colors"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[var(--ink-3)]" />
            <span>{isBn ? "রিপোর্ট ও বিশ্লেষণ" : "Analytics"}</span>
          </Link>
          <Link
            href="/pos"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--primary-hover)] text-[var(--accent-ink)] text-xs font-semibold transition-colors"
          >
            <Store className="w-3.5 h-3.5" />
            <span>{isBn ? "পিওএস টার্মিনাল" : "POS Terminal"}</span>
          </Link>
        </div>
      </div>

      {/* 2. Unified 4-Column Metric Stat Strip */}
      <BrambleStatStrip
        items={[
          {
            label: isBn ? "আজকের বিক্রয়" : "Today's Revenue",
            value: `৳ ${isBn ? toBnDigits(Math.round(kpis.revenue).toLocaleString("en-US")) : Math.round(kpis.revenue).toLocaleString()}`,
          },
          {
            label: isBn ? "গত ৭ দিন" : "Last 7 days",
            value: `৳ ${isBn ? toBnDigits(Math.round(last7DaysRevenue).toLocaleString("en-US")) : Math.round(last7DaysRevenue).toLocaleString()}`,
          },
          {
            label: isBn ? "আজকের অর্ডার" : "Orders today",
            value: `${isBn ? toBnDigits(kpis.orders) : kpis.orders}`,
          },
          {
            label: isBn ? "গড় অর্ডার মূল্য" : "Average order",
            value: `৳ ${isBn ? toBnDigits(avgOrderValue) : avgOrderValue}`,
            sparklineData: sparklineData.length >= 2 ? sparklineData : undefined,
            sparklineColor: "var(--accent)",
          },
        ]}
      />

      {/* 3. Hero Visual Grid (Sales Trend Area Chart + Gross Margin Ring) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Sales Chart (8 cols) */}
        <div className="lg:col-span-8">
          <BrambleSalesAreaChart
            data={salesByDay}
            totalRevenue={kpis.revenue}
            totalOrders={kpis.orders}
            isBn={isBn}
          />
        </div>

        {/* Margin & Profit Summary (4 cols) */}
        <div className="lg:col-span-4">
          <BrambleGoalRing
            title={isBn ? "গ্রস প্রফিট মার্জিন" : "Gross Profit Margin"}
            subtitle={isBn ? "মোট বিক্রয়ের বিপরীতে লাভ" : "Profit vs total revenue"}
            percentage={grossMarginPct}
            targetText={`৳ ${isBn ? toBnDigits(Math.round(kpis.revenue).toLocaleString("en-US")) : Math.round(kpis.revenue).toLocaleString()}`}
            facts={[
              {
                label: isBn ? "মোট লাভ (Gross)" : "Gross Profit",
                value: `৳ ${isBn ? toBnDigits(Math.round(kpis.grossProfit).toLocaleString("en-US")) : Math.round(kpis.grossProfit).toLocaleString()}`,
              },
              {
                label: isBn ? "পরিচালন ব্যয়" : "Operating Expenses",
                value: `৳ ${isBn ? toBnDigits(Math.round(kpis.operatingExpenses).toLocaleString("en-US")) : Math.round(kpis.operatingExpenses).toLocaleString()}`,
              },
              {
                label: isBn ? "নিট পরিচালন লাভ" : "Operating Profit",
                value: `৳ ${isBn ? toBnDigits(Math.round(kpis.operatingProfit).toLocaleString("en-US")) : Math.round(kpis.operatingProfit).toLocaleString()}`,
              },
            ]}
          />
        </div>
      </div>

      {/* 4. Lower Two-Column Section (Stock Health Tubes & Top Selling Sweets) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Low Stock Watchlist with Bramble Stock Tubes (6 cols) */}
        <div className="lg:col-span-6 bramble-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)]">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  {isBn ? "স্টক ঘাটতি সতর্কতা" : "Low Stock Alerts"}
                </h3>
                <p className="text-[11px] text-[var(--ink-3)]">
                  {isBn ? "যে মিষ্টি ও পণ্যের স্টক পুনরায় অর্ডার সীমার নিচে" : "Items nearing reorder threshold"}
                </p>
              </div>
            </div>
            <Link
              href="/inventory"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              {isBn ? "মজুদ খাতা →" : "View all →"}
            </Link>
          </div>

          <div className="divide-y divide-[var(--rule)] my-2">
            {lowStock.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--ink-3)]">
                {isBn ? "সব পণ্যের মজুদ পর্যাপ্ত রয়েছে" : "All products are sufficiently stocked"}
              </div>
            ) : (
              lowStock.slice(0, 4).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BrambleStockTube
                    stock={item.stockQty}
                    reorderLevel={item.reorderLevel}
                    maxCapacity={15}
                    name={item.name}
                    isBn={isBn}
                  />
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--ink)] leading-snug">{item.name}</h4>
                    <span className="text-[11px] font-mono text-[var(--ink-3)]">{item.sku}</span>
                  </div>
                </div>
                <div className="text-right">
                  <span
                    className={`bramble-tag ${
                      item.stockQty <= 0 ? "bad" : "warn"
                    } text-[11px] font-semibold`}
                  >
                    {item.stockQty <= 0
                      ? isBn
                        ? "মজুদ শেষ"
                        : "Sold out"
                      : isBn
                      ? `বাকি: ${toBnDigits(item.stockQty)}`
                      : `${item.stockQty} left`}
                  </span>
                </div>
              </div>
            ))) }
          </div>

          <div className="pt-2 border-t border-[var(--rule)]">
            <Link
              href="/purchases"
              className="text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] flex items-center justify-center py-1 rounded-lg hover:bg-[var(--hover)] transition-colors"
            >
              {isBn ? "+ নতুন ক্রয় চালান রিসিভ করুন" : "+ Receive Purchase Stock"}
            </Link>
          </div>
        </div>

        {/* Top Selling Artisanal Sweets with Glowing Swatches (6 cols) */}
        <div className="lg:col-span-6 bramble-card p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--rule)]">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                <TrendingUp className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  {isBn ? "সর্বাধিক বিক্রিত মিষ্টি" : "Top Selling Sweets"}
                </h3>
                <p className="text-[11px] text-[var(--ink-3)]">
                  {isBn ? "গত ৩০ দিনের বিক্রয় পরিমাণ ও আয়" : "Units and revenue in 30 days"}
                </p>
              </div>
            </div>
            <Link
              href="/products"
              className="text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              {isBn ? "ক্যাটালগ →" : "Catalog →"}
            </Link>
          </div>

          <div className="divide-y divide-[var(--rule)] my-2">
            {topProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--ink-3)]">
                {isBn ? "কোনো বিক্রয় তথ্য পাওয়া যায়নি" : "No sales recorded yet"}
              </div>
            ) : (
              topProducts.slice(0, 4).map((item, idx) => (
              <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BrambleSwatch
                    hue={idx === 0 ? 255 : idx === 1 ? 195 : idx === 2 ? 340 : 45}
                    size="sm"
                    category={item.name}
                  />
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--ink)] leading-snug">{item.name}</h4>
                    <span className="text-[11px] text-[var(--ink-3)]">
                      {isBn
                        ? `${toBnDigits(item.qty)}টি বিক্রি`
                        : `${item.qty} units sold`}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-[var(--ink)] tabular-nums">
                    ৳ {isBn ? toBnDigits(Math.round(item.revenue).toLocaleString("en-US")) : Math.round(item.revenue).toLocaleString()}
                  </div>
                </div>
              </div>
            ))) }
          </div>

          <div className="pt-2 border-t border-[var(--rule)]">
            <Link
              href="/sales"
              className="text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] flex items-center justify-center py-1 rounded-lg hover:bg-[var(--hover)] transition-colors"
            >
              {isBn ? "সম্পূর্ণ বিক্রয় খাতা দেখুন →" : "View complete sales ledger →"}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
