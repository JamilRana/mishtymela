import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSyncStore } from "@/services/syncEngine";
import { collectOfflineDue, recordOfflineExpense } from "@/services/offlineActions";
import { formatMoney, toBnDigits } from "@/utils/format";
import { COLORS } from "@/theme/tokens";

export function OperationsScreen() {
  const { snapshot } = useSyncStore();
  const [subTab, setSubTab] = useState<"EXPENSES" | "DUES" | "STOCK">("EXPENSES");

  // Expense form state
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expSaved, setExpSaved] = useState(false);

  // Due collection state
  const [dueAmounts, setDueAmounts] = useState<Record<string, string>>({});

  const defaultAccountId = snapshot.accounts[0]?.id || "";
  const dueContacts = snapshot.contacts.filter((c) => c.balance > 0);

  const handleSaveExpense = async () => {
    const amt = Number(expAmount);
    if (!amt || amt <= 0) return;
    await recordOfflineExpense({
      amount: amt,
      accountId: defaultAccountId,
      description: expDesc.trim() || "দৈনিক খরচ",
    });
    setExpAmount("");
    setExpDesc("");
    setExpSaved(true);
    setTimeout(() => setExpSaved(false), 2000);
  };

  const handleCollectDue = async (contactId: string) => {
    const amt = Number(dueAmounts[contactId]);
    if (!amt || amt <= 0) return;
    await collectOfflineDue({
      contactId,
      amount: amt,
      accountId: defaultAccountId,
    });
    setDueAmounts((prev) => ({ ...prev, [contactId]: "" }));
  };

  return (
    <View style={styles.root}>
      {/* Sub-navigation Tabs */}
      <View style={styles.tabs}>
        {[
          { id: "EXPENSES" as const, label: "দৈনিক খরচ" },
          { id: "DUES" as const, label: `বাকি (${toBnDigits(dueContacts.length)})` },
          { id: "STOCK" as const, label: "মজুদ স্টক" },
        ].map((t) => (
          <Pressable
            key={t.id}
            style={[styles.tabBtn, subTab === t.id && styles.tabBtnActive]}
            onPress={() => setSubTab(t.id)}
          >
            <Text style={[styles.tabText, subTab === t.id && { color: COLORS.accentInk }]}>
              {t.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {subTab === "EXPENSES" && (
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>দ্রুত খরচ এন্ট্রি (অফলাইন সাপোর্টেড)</Text>
            <TextInput
              style={styles.input}
              placeholder="টাকার পরিমাণ (৳)"
              keyboardType="numeric"
              value={expAmount}
              onChangeText={setExpAmount}
            />
            <TextInput
              style={styles.input}
              placeholder="বিবরণ (যেমন: দুধ, বরফ, চিনি, পরিবহন)"
              value={expDesc}
              onChangeText={setExpDesc}
            />
            <Pressable style={styles.primaryBtn} onPress={handleSaveExpense}>
              <Text style={styles.primaryBtnText}>খরচ সেভ করুন</Text>
            </Pressable>
            {expSaved && <Text style={styles.savedNote}>খরচ সংরক্ষিত হয়েছে।</Text>}
          </View>
        </ScrollView>
      )}

      {subTab === "DUES" && (
        <FlatList
          data={dueContacts}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 14, gap: 10 }}
          ListEmptyComponent={<Text style={styles.empty}>কোনো কাস্টমার বাকি নেই।</Text>}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.itemTitle}>{item.name}</Text>
                  <Text style={styles.itemSub}>{item.phone || "নম্বর নেই"}</Text>
                </View>
                <Text style={styles.dueAmt}>{formatMoney(item.balance)}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="আদায় (৳)"
                  keyboardType="numeric"
                  value={dueAmounts[item.id] || ""}
                  onChangeText={(v) => setDueAmounts((p) => ({ ...p, [item.id]: v }))}
                />
                <Pressable
                  style={styles.collectBtn}
                  onPress={() => handleCollectDue(item.id)}
                >
                  <Text style={styles.primaryBtnText}>জমা নিন</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}

      {subTab === "STOCK" && (
        <FlatList
          data={snapshot.products}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: 14, gap: 8 }}
          renderItem={({ item }) => {
            const low = item.stockQty <= item.reorderLevel;
            return (
              <View style={styles.stockRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{item.name}</Text>
                  <Text style={styles.itemSub}>
                    {item.sku} · {formatMoney(item.sellingPrice)}/{item.unit}
                  </Text>
                </View>
                <View style={[styles.stockPill, low && { backgroundColor: COLORS.redSoft }]}>
                  <Text style={[styles.stockText, low && { color: COLORS.red }]}>
                    {toBnDigits(item.stockQty)} {item.unit}
                  </Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  tabs: {
    flexDirection: "row",
    gap: 8,
    padding: 14,
    paddingBottom: 6,
  },
  tabBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.rule,
    alignItems: "center",
    justifyContent: "center",
  },
  tabBtnActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  tabText: { fontSize: 12, fontWeight: "700", color: COLORS.ink2 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
    gap: 10,
  },
  cardTitle: { fontSize: 14, fontWeight: "800", color: COLORS.ink },
  input: {
    height: 44,
    backgroundColor: COLORS.well,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 15,
    color: COLORS.ink,
  },
  primaryBtn: {
    height: 44,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  collectBtn: {
    height: 44,
    paddingHorizontal: 16,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: COLORS.accentInk, fontSize: 13, fontWeight: "700" },
  savedNote: { color: COLORS.green, fontSize: 12, fontWeight: "700" },
  empty: { textAlign: "center", color: COLORS.ink3, marginTop: 40, fontSize: 13 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemTitle: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
  itemSub: { fontSize: 11, color: COLORS.ink3, marginTop: 2 },
  dueAmt: { fontSize: 16, fontWeight: "800", color: COLORS.red },
  stockRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 12,
  },
  stockPill: {
    backgroundColor: COLORS.greenSoft,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  stockText: { fontSize: 12, fontWeight: "800", color: COLORS.green },
});
