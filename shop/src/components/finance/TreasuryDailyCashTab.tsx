"use client";

import React, { useState } from "react";
import {
  Sunrise,
  Sunset,
  ArrowLeftRight,
  Plus,
  RotateCcw,
  Building2,
  Smartphone,
  Banknote,
  Vault,
  User,
  ShieldCheck,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { MoneyText } from "@/components/shared/MoneyText";
import { OpenDayModal } from "./OpenDayModal";
import { TransferModal } from "./TransferModal";
import { CloseDayWizard } from "./CloseDayWizard";
import { prepareClosingAction, reopenLastDayAction } from "@/actions/treasury";
import { toBnDigits } from "@/lib/bangla-numbers";
import { useHydratedLanguage } from "@/stores/language";

interface AccountData {
  id: string;
  name: string;
  type: string;
  balance: number;
}

interface TreasuryDailyCashTabProps {
  accounts: AccountData[];
  currentSession: {
    id: string;
    businessDate: string;
    openedAt: string;
    status: string;
    openedBy: { id: string; name: string; role: string };
    note?: string | null;
  } | null;
  lastClosedSession: {
    id: string;
    businessDate: string;
    closedAt: string | null;
    closedBy: { id: string; name: string; role: string } | null;
    approvedBy: { id: string; name: string; role: string } | null;
    closings: {
      accountId: string;
      accountName: string;
      countedBalance: number;
      variance: number;
      varianceReason?: string | null;
    }[];
  } | null;
  userRole?: string;
  onRefresh?: () => void;
  onOpenExpenseModal: () => void;
}

export const TreasuryDailyCashTab: React.FC<TreasuryDailyCashTabProps> = ({
  accounts,
  currentSession,
  lastClosedSession,
  userRole,
  onRefresh,
  onOpenExpenseModal,
}) => {
  const { language } = useHydratedLanguage();
  const isBn = language === "bn";

  const [isOpenDayOpen, setIsOpenDayOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [isCloseWizardOpen, setIsCloseWizardOpen] = useState(false);
  const [closingPrepData, setClosingPrepData] = useState<any | null>(null);
  const [isPrepLoading, setIsPrepLoading] = useState(false);
  const [isReopening, setIsReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);

  const cashAccount = accounts.find((a) => a.type === "CASH");
  const previousCash = lastClosedSession?.closings?.find(
    (c) => c.accountId === cashAccount?.id
  )?.countedBalance ?? (cashAccount?.balance || 0);

  const isOwner = userRole === "OWNER" || userRole === "ADMIN";

  const handleStartClosing = async () => {
    setIsPrepLoading(true);
    try {
      const data = await prepareClosingAction();
      setClosingPrepData(data);
      setIsCloseWizardOpen(true);
    } catch (err: any) {
      alert(err?.message || "Failed to prepare daily closing.");
    } finally {
      setIsPrepLoading(false);
    }
  };

  const handleReopen = async () => {
    if (!confirm(isBn ? "আপনি কি নিশ্চিতভাবে গতকালের ক্লোজ করা দিন পুনরায় খুলতে চান?" : "Are you sure you want to reopen the last closed session?")) {
      return;
    }
    setIsReopening(true);
    setReopenError(null);
    try {
      const res = await reopenLastDayAction();
      if (!res.success) {
        setReopenError(res.error);
        return;
      }
      onRefresh?.();
      window.location.reload();
    } catch (err: any) {
      setReopenError(err?.message || "Failed to reopen session");
    } finally {
      setIsReopening(false);
    }
  };

  const getAccountIcon = (type: string) => {
    switch (type) {
      case "CASH":
        return <Banknote className="w-5 h-5 text-[var(--green)]" />;
      case "BANK":
        return <Building2 className="w-5 h-5 text-[var(--accent)]" />;
      case "MOBILE":
        return <Smartphone className="w-5 h-5 text-[var(--red)]" />;
      case "SAFE":
        return <Vault className="w-5 h-5 text-[var(--amber)]" />;
      case "OWNER":
        return <User className="w-5 h-5 text-purple-600" />;
      default:
        return <Banknote className="w-5 h-5 text-[var(--ink-2)]" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Session Status Hero Bar */}
      <div
        className={`p-5 rounded-[var(--r)] border transition-all ${
          currentSession
            ? "bg-gradient-to-r from-emerald-900/5 via-teal-900/5 to-slate-900/5 border-[var(--green-soft)]"
            : "bg-gradient-to-r from-amber-900/5 via-orange-900/5 to-slate-900/5 border-[var(--amber-soft)]"
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  currentSession ? "bg-emerald-600" : "bg-[var(--accent)]"
                }`}
              />
              <span className="text-xs font-bold text-[var(--ink-2)]">
                {currentSession
                  ? isBn
                    ? "সক্রিয় ট্রেডিং সেশন চলমান"
                    : "Active Trading Session Open"
                  : isBn
                  ? "সেশন বন্ধ / খোলা হয়নি"
                  : "Session Closed / Not Opened"}
              </span>
            </div>

            <h2 className="text-lg font-bold text-[var(--ink)]">
              {currentSession ? (
                <>
                  {isBn ? "দিনের হিসাব খোলা হয়েছে: " : "Day Open since: "}
                  <span className="text-[var(--green)]">
                    {new Date(currentSession.openedAt).toLocaleTimeString("en-GB", {
                      timeZone: "Asia/Dhaka",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span className="text-xs font-normal text-[var(--ink-2)] ml-2">
                    ({isBn ? "প্রস্তুতকারক:" : "Opened by:"} {currentSession.openedBy.name} • {currentSession.openedBy.role})
                  </span>
                </>
              ) : (
                <>
                  {lastClosedSession ? (
                    <>
                      {isBn ? "সর্বশেষ দিন সমাপ্ত: " : "Last Closed at: "}
                      {lastClosedSession.closedAt ? (
                        <span className="text-[var(--ink-2)]">
                          {new Date(lastClosedSession.closedAt).toLocaleDateString("en-GB", {
                            timeZone: "Asia/Dhaka",
                            day: "2-digit",
                            month: "short",
                          })}{" "}
                          {new Date(lastClosedSession.closedAt).toLocaleTimeString("en-GB", {
                            timeZone: "Asia/Dhaka",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      ) : null}
                    </>
                  ) : (
                    isBn ? "আজকের ট্রেডিং সেশন এখনও শুরু হয়নি" : "Trading day has not been opened yet"
                  )}
                </>
              )}
            </h2>

            {currentSession?.note && (
              <p className="text-xs text-[var(--ink-2)] font-medium">
                {isBn ? "নোট: " : "Note: "} {currentSession.note}
              </p>
            )}

            {reopenError && (
              <p className="text-xs text-[var(--red)] font-bold">{reopenError}</p>
            )}
          </div>

          {/* Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {!currentSession ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsOpenDayOpen(true)}
                  className="h-10 px-4 rounded-[var(--r-sm)] bg-[var(--accent)] hover:opacity-90 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Sunrise className="w-4 h-4" />
                  <span>{isBn ? "দিন শুরু করুন (Open Day)" : "Open Trading Day"}</span>
                </button>

                {isOwner && lastClosedSession && (
                  <button
                    type="button"
                    disabled={isReopening}
                    onClick={handleReopen}
                    className="h-10 px-3.5 rounded-[var(--r-sm)] border border-[var(--rule-strong)] bg-[var(--sheet)] hover:bg-[var(--well)] text-[var(--ink-2)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[var(--ink-3)]" />
                    <span>{isReopening ? (isBn ? "খুলছে..." : "Reopening...") : isBn ? "সর্বশেষ দিন পুনরায় খুলুন" : "Reopen Last Day"}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setIsTransferOpen(true)}
                  className="h-10 px-3.5 rounded-[var(--r-sm)] border border-[var(--rule)] bg-[var(--sheet)] hover:bg-[var(--well)] text-[var(--ink-2)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                  <span>{isBn ? "ট্রান্সফার" : "Transfer"}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenExpenseModal}
                  className="h-10 px-3.5 rounded-[var(--r-sm)] border border-[var(--rule)] bg-[var(--sheet)] hover:bg-[var(--well)] text-[var(--ink-2)] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-[var(--red)]" />
                  <span>{isBn ? "ব্যয় যুক্ত করুন" : "Add Expense"}</span>
                </button>

                <button
                  type="button"
                  disabled={isPrepLoading}
                  onClick={handleStartClosing}
                  className="h-10 px-4 rounded-[var(--r-sm)] bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Sunset className="w-4 h-4" />
                  <span>{isPrepLoading ? (isBn ? "হিসাব প্রস্তুত হচ্ছে..." : "Preparing...") : isBn ? "দিনের হিসাব সমাপ্ত করুন" : "Close Day"}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Account Balances Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink)] flex items-center gap-2">
            <Vault className="w-4 h-4 text-[var(--ink-2)]" />
            <span>{isBn ? "অ্যাকাউন্ট ব্যালেন্স ও তারল্য" : "Account Balances & Liquidity"}</span>
          </h3>
          <span className="text-xs text-[var(--ink-2)]">
            {isBn ? "মোট ব্যালেন্স:" : "Total Balance:"}{" "}
            <span className="font-bold text-[var(--ink)] tabular-nums">
              ৳{isBn ? toBnDigits(accounts.reduce((sum, a) => sum + a.balance, 0).toFixed(2)) : accounts.reduce((sum, a) => sum + a.balance, 0).toFixed(2)}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="p-4 bg-[var(--sheet)] rounded-[var(--r-sm)] border border-[var(--rule)] hover:border-[var(--rule-strong)] transition-all flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-[var(--well)] rounded-[var(--r-sm)] border border-[var(--rule)]">
                    {getAccountIcon(acc.type)}
                  </div>
                  <div>
                    <h4 className="font-bold text-[var(--ink)] text-sm">{acc.name}</h4>
                    <span className="text-xs font-semibold text-[var(--ink-2)] tracking-wide">
                      {acc.type}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsTransferOpen(true)}
                  title={isBn ? "এই অ্যাকাউন্ট থেকে ট্রান্সফার" : "Transfer from this account"}
                  className="p-1.5 rounded-lg text-[var(--ink-3)] hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 pt-3 border-t border-[var(--rule)] flex items-baseline justify-between">
                <span className="text-xs text-[var(--ink-2)] font-medium">
                  {isBn ? "বর্তমান স্থিতি:" : "Current Balance:"}
                </span>
                <span className="text-lg font-bold text-[var(--ink)] tabular-nums">
                  ৳{isBn ? toBnDigits(acc.balance.toFixed(2)) : acc.balance.toFixed(2)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Open Day Modal */}
      <OpenDayModal
        isOpen={isOpenDayOpen}
        onClose={() => setIsOpenDayOpen(false)}
        previousCash={previousCash}
        accounts={accounts}
        onSuccess={() => {
          onRefresh?.();
          window.location.reload();
        }}
      />

      {/* Transfer Modal */}
      <TransferModal
        isOpen={isTransferOpen}
        onClose={() => setIsTransferOpen(false)}
        accounts={accounts}
        onSuccess={() => {
          onRefresh?.();
          window.location.reload();
        }}
      />

      {/* Close Day Wizard */}
      {closingPrepData && (
        <CloseDayWizard
          isOpen={isCloseWizardOpen}
          onClose={() => setIsCloseWizardOpen(false)}
          prepData={closingPrepData}
          currentUserId={currentSession?.openedBy.id || ""}
          onSuccess={() => {
            onRefresh?.();
            window.location.reload();
          }}
        />
      )}
    </div>
  );
};
