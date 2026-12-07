import React from "react";
import { Alert } from "react-native";
import { discardMutation, getPendingCount, getRejectedMutations, type RejectedMutation } from "@/db/database";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { RefreshCw, LogOut, PlayCircle } from "lucide-react-native";
import { useAuthStore } from "@/stores/authStore";
import { useSyncStore } from "@/services/syncEngine";
import { openOfflineDay } from "@/services/offlineActions";
import { formatMoney, toBnDigits } from "@/utils/format";
import { COLORS } from "@/theme/tokens";

export function TodayScreen() {
  const { user, organization, logout } = useAuthStore();

  const confirmLogout = async () => {
    const pending = (await getPendingCount()) + (await getRejectedMutations()).length;
    if (pending > 0) {
      Alert.alert(
        "লগআউট",
        `${pending}টি এন্ট্রি এখনো সার্ভারে যায়নি। লগআউট করলে এগুলো হারিয়ে যাবে। আগে সিঙ্ক করুন।`,
        [
          { text: "বাতিল", style: "cancel" },
          { text: "সিঙ্ক করুন", onPress: () => void useSyncStore.getState().syncNow() },
          { text: "তবুও লগআউট", style: "destructive", onPress: () => void logout() },
        ]
      );
    } else {
      Alert.alert("লগআউট", "লগআউট করবেন?", [
        { text: "বাতিল", style: "cancel" },
        { text: "লগআউট", onPress: () => void logout() },
      ]);
    }
  };
  const { snapshot, pendingCount, isOnline, isSyncing, lastError, syncNow } = useSyncStore();
  const { todaySummary, daySession } = snapshot;

  const [rejected, setRejected] = React.useState<RejectedMutation[]>([]);
  React.useEffect(() => {
    void getRejectedMutations().then(setRejected);
  }, [pendingCount, snapshot.lastSyncedAt, lastError]);

  const TYPE_LABEL: Record<string, string> = {
    CREATE_SALE: "বিক্রয়",
    CREATE_TX: "আয়/খরচ",
    CREATE_ORDER: "অর্ডার",
    UPDATE_ORDER_STATUS: "অর্ডার স্ট্যাটাস",
    COLLECT_DUE: "বাকি আদায়",
    OPEN_DAY: "দিন শুরু",
  };

  const confirmDiscard = (key: string) => {
    Alert.alert(
      "এন্ট্রি বাদ দেবেন?",
      "বাদ দিলে এটি আর সার্ভারে যাবে না। আগে ম্যানেজারকে জানান।",
      [
        { text: "বাতিল", style: "cancel" },
        {
          text: "বাদ দিন",
          style: "destructive",
          onPress: async () => {
            await discardMutation(key);
            setRejected(await getRejectedMutations());
            await useSyncStore.getState().refreshLocal();
          },
        },
      ]
    );
  };

  const lowStockCount = snapshot.products.filter(
    (p) => p.isSellable && p.stockQty <= p.reorderLevel
  ).length;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={syncNow} />}
    >
      <View style={styles.headerCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.shopName}>{organization?.name || "মিষ্টি মেলা"}</Text>
          <Text style={styles.staffMeta}>
            {user?.name} ({user?.role})
          </Text>
        </View>
        <Pressable
          onPress={confirmLogout}
          accessibilityLabel="লগআউট"
          style={styles.logoutBtn}
        >
          <LogOut size={16} color={COLORS.red} />
          <Text style={styles.logoutText}>লগআউট</Text>
        </Pressable>
      </View>

      {rejected.length > 0 && (
        <View style={styles.attentionCard}>
          <Text style={styles.attentionTitle}>{toBnDigits(rejected.length)}টি এন্ট্রি সার্ভার গ্রহণ করেনি</Text>
          {rejected.map((r) => (
            <View key={r.idempotencyKey} style={styles.attentionRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.attentionText}>
                  {TYPE_LABEL[r.type] || r.type} · {new Date(r.createdAt).toLocaleString()}
                </Text>
                <Text style={styles.attentionReason}>{r.lastError}</Text>
              </View>
              <Pressable onPress={() => confirmDiscard(r.idempotencyKey)} style={styles.attentionBtn}>
                <Text style={styles.attentionBtnText}>বাদ দিন</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {/* Day Session Banner */}
      <View style={styles.sessionCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sessionTitle}>
            {daySession ? "আজকের কাউন্টার চালু আছে" : "আজকের কাউন্টার খোলা হয়নি"}
          </Text>
          <Text style={styles.sessionSub}>
            {daySession
              ? `শুরু: ${new Date(daySession.openedAt).toLocaleTimeString()}`
              : "অফলাইনে থাকলেও কাউন্টার শুরু করতে পারেন"}
          </Text>
        </View>
        {!daySession && (
          <Pressable style={styles.openDayBtn} onPress={() => openOfflineDay()}>
            <PlayCircle size={16} color={COLORS.accentInk} />
            <Text style={styles.openDayText}>দিন শুরু</Text>
          </Pressable>
        )}
      </View>

      {/* KPI Grid */}
      <View style={styles.grid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>আজকের বিক্রয়</Text>
          <Text style={styles.kpiValue}>{formatMoney(todaySummary.revenue)}</Text>
          <Text style={styles.kpiSub}>{toBnDigits(todaySummary.ordersCount)}টি অর্ডার</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>নগদ সংগ্রহ</Text>
          <Text style={[styles.kpiValue, { color: COLORS.green }]}>
            {formatMoney(todaySummary.collected)}
          </Text>
          <Text style={styles.kpiSub}>বাকি: {formatMoney(todaySummary.due)}</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>আজকের খরচ</Text>
          <Text style={[styles.kpiValue, { color: COLORS.red }]}>
            {formatMoney(todaySummary.expenses)}
          </Text>
          <Text style={styles.kpiSub}>ক্যাশ আউট</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>কম স্টক সতর্কতা</Text>
          <Text style={[styles.kpiValue, { color: COLORS.accent }]}>
            {toBnDigits(lowStockCount)}টি
          </Text>
          <Text style={styles.kpiSub}>মোট {toBnDigits(snapshot.products.length)} পণ্য</Text>
        </View>
      </View>

      {/* Sync Status Card */}
      <View style={styles.syncCard}>
        <View style={styles.syncRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.syncTitle}>
              {isOnline ? "অনলাইন সংযোগ সক্রিয়" : "অফলাইন মোড (লোকাল সেভ হচ্ছে)"}
            </Text>
            <Text style={styles.syncSub}>
              অপেক্ষমান সিঙ্ক: {toBnDigits(pendingCount)}টি · শেষ সিঙ্ক:{" "}
              {snapshot.lastSyncedAt
                ? new Date(snapshot.lastSyncedAt).toLocaleTimeString()
                : "এখনও নয়"}
            </Text>
          </View>
          <Pressable
            style={[styles.syncBtn, (!isOnline || isSyncing) && { opacity: 0.5 }]}
            onPress={syncNow}
            disabled={!isOnline || isSyncing}
          >
            <RefreshCw size={15} color={COLORS.accentInk} />
            <Text style={styles.syncBtnText}>{isSyncing ? "সিঙ্ক..." : "সিঙ্ক"}</Text>
          </Pressable>
        </View>
        {lastError && <Text style={styles.errText}>{lastError}</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  attentionCard: { backgroundColor: "#FEF2F2", borderColor: "#FECACA", borderWidth: 1, borderRadius: 10, padding: 12, gap: 8 },
  attentionTitle: { fontSize: 14, fontWeight: "700", color: COLORS.red },
  attentionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  attentionText: { fontSize: 13, fontWeight: "600", color: "#111827" },
  attentionReason: { fontSize: 12, color: "#6B7280" },
  attentionBtn: { minHeight: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  attentionBtnText: { fontSize: 13, fontWeight: "700", color: COLORS.red },
  root: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 14, gap: 12 },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
  },
  shopName: { fontSize: 17, fontWeight: "800", color: COLORS.ink },
  staffMeta: { fontSize: 12, color: COLORS.ink3, marginTop: 2 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.redSoft,
  },
  logoutText: { fontSize: 12, fontWeight: "700", color: COLORS.red },
  sessionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
  },
  sessionTitle: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
  sessionSub: { fontSize: 12, color: COLORS.ink3, marginTop: 2 },
  openDayBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  openDayText: { color: COLORS.accentInk, fontSize: 12, fontWeight: "700" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  kpiCard: {
    width: "48.4%",
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
  },
  kpiLabel: { fontSize: 12, color: COLORS.ink3, fontWeight: "600" },
  kpiValue: { fontSize: 20, fontWeight: "800", color: COLORS.ink, marginVertical: 4 },
  kpiSub: { fontSize: 11, color: COLORS.ink2 },
  syncCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
  },
  syncRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  syncTitle: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  syncSub: { fontSize: 11, color: COLORS.ink3, marginTop: 2 },
  syncBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  syncBtnText: { color: COLORS.accentInk, fontSize: 12, fontWeight: "700" },
  errText: { marginTop: 8, fontSize: 12, color: COLORS.red, fontWeight: "600" },
});
