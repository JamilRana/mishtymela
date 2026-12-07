"use client";

import React, { useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { toBnDigits } from "@/lib/bangla-numbers";

interface SalesChartProps {
  data: Array<{ day: string; revenue: number; orders: number }>;
  totalRevenue?: number;
  totalOrders?: number;
  isBn?: boolean;
}

export const BrambleSalesAreaChart: React.FC<SalesChartProps> = ({
  data,
  totalRevenue = 0,
  totalOrders = 0,
  isBn = true,
}) => {
  const [range, setRange] = useState<"7D" | "30D" | "90D" | "12M">("30D");

  const chartData = (data || []).map((d) => ({
    day: d.day,
    revenue: d.revenue,
    orders: d.orders,
  }));

  const sumRevenue = data?.reduce((acc, d) => acc + d.revenue, 0) ?? totalRevenue;
  const sumOrders = data?.reduce((acc, d) => acc + d.orders, 0) ?? totalOrders;

  return (
    <div className="bramble-card p-6 flex flex-col justify-between">
      {/* Card Header & Range Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4">
        <div>
          <h3 className="text-base font-semibold text-[var(--ink)] tracking-tight">
            {isBn ? "বিক্রয় ও ট্রেন্ড" : "Sales"}
          </h3>
          <p className="text-xs text-[var(--ink-3)] mt-0.5">
            {isBn
              ? `${toBnDigits(sumOrders)}টি অর্ডার · দৈনিক হিসাব, গত ৩০ দিন`
              : `${sumOrders} orders · daily, last 30 days`}
          </p>
        </div>

        {/* Range Pill Selectors */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-0.5 bg-[var(--well)] p-1 rounded-[var(--r-sm)] border border-[var(--rule)]">
            {(["7D", "30D", "90D", "12M"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all ${
                  range === r
                    ? "bg-[var(--sheet-solid)] text-[var(--ink)]"
                    : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                }`}
              >
                {isBn
                  ? r === "7D"
                    ? "৭ দিন"
                    : r === "30D"
                    ? "৩০ দিন"
                    : r === "90D"
                    ? "৯০ দিন"
                    : "১ বছর"
                  : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Big Figure */}
      <div className="flex items-baseline gap-3 mb-4">
        <span className="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)] tabular-nums">
          ৳ {isBn ? toBnDigits(Math.round(sumRevenue).toLocaleString("en-US")) : Math.round(sumRevenue).toLocaleString()}
        </span>
      </div>

      {/* Smooth Area Chart */}
      <div className="h-64 w-full">
        {chartData.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[var(--ink-3)] border border-dashed border-[var(--rule)] rounded-[var(--r-sm)]">
            {isBn ? "এই সময়কালে কোনো বিক্রয় তথ্য নেই" : "No sales data for this period"}
          </div>
        ) : (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="brambleSalesGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
                <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--rule)" />

            <XAxis
              dataKey="day"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--ink-3)", fontSize: 11 }}
              tickFormatter={(val) => {
                if (val.includes("-")) {
                  const parts = val.split("-");
                  return `${parts[2]}/${parts[1]}`;
                }
                return val;
              }}
            />

            <YAxis
              orientation="right"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--ink-3)", fontSize: 11 }}
              tickFormatter={(val) => `৳${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const item = payload[0].payload;
                  return (
                    <div className="glass-solid p-3 rounded-[var(--r-sm)] shadow-lg border border-[var(--rule-strong)] text-xs">
                      <p className="font-semibold text-[var(--ink)]">{item.day}</p>
                      <p className="text-[var(--accent)] font-bold mt-1 text-sm tabular-nums">
                        ৳ {isBn ? toBnDigits(Math.round(item.revenue)) : Math.round(item.revenue)}
                      </p>
                      <p className="text-[var(--ink-3)] text-xs mt-0.5">
                        {isBn ? `${toBnDigits(item.orders || 0)}টি অর্ডার` : `${item.orders} orders`}
                      </p>
                    </div>
                  );
                }
                return null;
              }}
            />

            {/* Primary Sales Area */}
            <Area
              type="monotone"
              dataKey="revenue"
              stroke="var(--accent)"
              strokeWidth={2}
              fill="url(#brambleSalesGrad)"
              activeDot={{ r: 5, fill: "var(--accent)", stroke: "var(--sheet-solid)", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
        )}
      </div>

      {/* Chart Legend Footer */}
      <div className="flex items-center gap-4 text-xs text-[var(--ink-3)] pt-3 border-t border-[var(--rule)]">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-1 rounded-full bg-[var(--accent)]" />
          <span>{isBn ? "বর্তমান সময়কাল" : "This period"}</span>
        </div>
      </div>
    </div>
  );
};
