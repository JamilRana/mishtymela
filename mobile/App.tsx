import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { CalendarCheck, LayoutDashboard, Layers, Settings, Store, Wifi, WifiOff } from "lucide-react-native";
import { useAuthStore } from "@/stores/authStore";
import { useSyncStore } from "@/services/syncEngine";
import { registerBackgroundSync } from "@/services/backgroundSync";
import { LoginScreen } from "@/screens/LoginScreen";
import { TodayScreen } from "@/screens/TodayScreen";
import { PosScreen } from "@/screens/PosScreen";
import { OrdersScreen } from "@/screens/OrdersScreen";
import { OperationsScreen } from "@/screens/OperationsScreen";
import { PrinterSettingsScreen } from "@/screens/PrinterSettingsScreen";
import { toBnDigits } from "@/utils/format";
import { COLORS } from "@/theme/tokens";

type TabKey = "TODAY" | "POS" | "ORDERS" | "MORE" | "PRINTER";

export default function App() {
  const { hydrated, isAuthenticated, hydrate } = useAuthStore();
  const { isOnline, isSyncing, pendingCount, init, syncNow } = useSyncStore();
  const [tab, setTab] = useState<TabKey>("POS");

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cleanup: (() => void) | undefined;
    registerBackgroundSync();
    init().then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, [isAuthenticated, init]);

  if (!hydrated) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={COLORS.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        {!isAuthenticated ? (
          <LoginScreen />
        ) : (
          <View style={styles.container}>
            {/* Persistent Network & Offline Sync Status Bar */}
            <View style={styles.syncHeader}>
              <View style={styles.statusLeft}>
                {isOnline ? (
                  <Wifi size={14} color={COLORS.green} />
                ) : (
                  <WifiOff size={14} color={COLORS.red} />
                )}
                <Text style={styles.statusText}>
                  {isOnline ? "অনলাইন" : "অফলাইন মোড"}
                </Text>
              </View>

              <Pressable
                style={[styles.pendingPill, pendingCount > 0 && styles.pendingPillWarn]}
                onPress={syncNow}
              >
                <Text
                  style={[
                    styles.pendingText,
                    pendingCount > 0 && { color: COLORS.accent },
                  ]}
                >
                  {isSyncing
                    ? "সিঙ্ক হচ্ছে..."
                    : pendingCount > 0
                    ? `অপেক্ষমান: ${toBnDigits(pendingCount)}`
                    : "সব সিঙ্ক হয়েছে"}
                </Text>
              </Pressable>
            </View>

            {/* Active Screen */}
            <View style={{ flex: 1 }}>
              {tab === "TODAY" && <TodayScreen />}
              {tab === "POS" && <PosScreen />}
              {tab === "ORDERS" && <OrdersScreen />}
              {tab === "MORE" && <OperationsScreen />}
              {tab === "PRINTER" && <PrinterSettingsScreen />}
            </View>

            {/* Bottom Navigation */}
            <View style={styles.bottomNav}>
              {[
                { key: "TODAY" as const, label: "আজকের", Icon: LayoutDashboard },
                { key: "POS" as const, label: "পিওএস", Icon: Store },
                { key: "ORDERS" as const, label: "অর্ডার", Icon: CalendarCheck },
                { key: "MORE" as const, label: "খরচ/বাকি", Icon: Layers },
                { key: "PRINTER" as const, label: "সেটিংস", Icon: Settings },
              ].map(({ key, label, Icon }) => {
                const active = tab === key;
                return (
                  <Pressable
                    key={key}
                    style={styles.navItem}
                    onPress={() => setTab(key)}
                  >
                    {active && <View style={styles.navActiveBar} />}
                    <Icon size={20} color={active ? COLORS.ink : COLORS.ink3} />
                    <Text
                      style={[
                        styles.navLabel,
                        active && { color: COLORS.ink, fontWeight: "800" },
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.bg },
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1 },
  syncHeader: {
    height: 38,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.rule,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusText: { fontSize: 12, fontWeight: "700", color: COLORS.ink2 },
  pendingPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: COLORS.well,
  },
  pendingPillWarn: { backgroundColor: COLORS.accentSoft },
  pendingText: { fontSize: 11, fontWeight: "700", color: COLORS.ink3 },
  bottomNav: {
    height: 60,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.rule,
    flexDirection: "row",
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    position: "relative",
  },
  navActiveBar: {
    position: "absolute",
    top: 0,
    width: 32,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  navLabel: { fontSize: 11, fontWeight: "600", color: COLORS.ink3 },
});
