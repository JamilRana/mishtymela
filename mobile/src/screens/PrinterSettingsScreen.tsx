import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useAuthStore } from "@/stores/authStore";
import { getPendingCount, getRejectedMutations } from "@/db/database";
import { ReceiptSheet, type SheetRef } from "@/printing/ReceiptSheet";
import {
  DEFAULT_PRINTER_SETTINGS,
  listPairedPrinters,
  loadPrinterSettings,
  printReceiptView,
  savePrinterSettings,
  type PrinterMode,
  type PrinterSettings,
} from "@/printing/printerService";
import type { LocalReceipt } from "@/types/models";
import { COLORS } from "@/theme/tokens";

const SAMPLE: LocalReceipt = {
  receiptNo: "TEST-0001",
  createdAt: new Date().toISOString(),
  customerName: null,
  items: [
    { name: "রসগোল্লা", quantity: 1, unit: "kg", unitPrice: 600, lineTotal: 600 },
    { name: "সন্দেশ", quantity: 0.5, unit: "kg", unitPrice: 800, lineTotal: 400 },
  ],
  subtotal: 1000,
  discount: 0,
  total: 1000,
  paid: 1000,
  due: 0,
  paymentMethod: "Cash",
};

const MODES: Array<{ key: PrinterMode; label: string }> = [
  { key: "none", label: "নেই" },
  { key: "bluetooth", label: "ব্লুটুথ" },
  { key: "wifi", label: "ওয়াই-ফাই" },
];

export function PrinterSettingsScreen() {
  const { organization, user } = useAuthStore();
  const [s, setS] = useState<PrinterSettings>(DEFAULT_PRINTER_SETTINGS);
  const [devices, setDevices] = useState<Array<{ name: string; address: string }>>([]);
  const [busy, setBusy] = useState<"" | "scan" | "test">("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const sheetRef = useRef<SheetRef>(null);

  useEffect(() => {
    void loadPrinterSettings().then(setS);
  }, []);

  const update = (patch: Partial<PrinterSettings>) => setS((prev) => ({ ...prev, ...patch }));

  const scan = async () => {
    setBusy("scan");
    setMsg(null);
    try {
      const list = await listPairedPrinters();
      setDevices(list);
      if (list.length === 0) {
        setMsg({ ok: false, text: "কোনো জোড়া লাগানো ডিভাইস নেই। আগে ফোনের ব্লুটুথ সেটিংসে প্রিন্টার পেয়ার করুন।" });
      }
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || "ডিভাইস তালিকা পাওয়া যায়নি।" });
    } finally {
      setBusy("");
    }
  };

  const signOutEverywhere = async () => {
    try {
      const { token, apiUrl, logout } = useAuthStore.getState();
      const res = await fetch(`${apiUrl}/api/mobile/auth/logout-all`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("সার্ভারে পৌঁছানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।");
      await logout();
    } catch (e: any) {
      Alert.alert("লগআউট হয়নি", e?.message || "আবার চেষ্টা করুন।");
    }
  };

  const confirmSignOutEverywhere = async () => {
    const pending = (await getPendingCount()) + (await getRejectedMutations()).length;
    Alert.alert(
      "সব ডিভাইস থেকে লগআউট",
      pending > 0
        ? `${pending}টি এন্ট্রি এখনো সার্ভারে যায়নি; লগআউট করলে এগুলো হারিয়ে যাবে। আগে সিঙ্ক করুন।`
        : "এই ফোনসহ সব ডিভাইসে আপনার লগইন বন্ধ হবে।",
      [
        { text: "বাতিল", style: "cancel" },
        { text: "লগআউট", style: "destructive", onPress: () => void signOutEverywhere() },
      ]
    );
  };

  const normalized = (): PrinterSettings => ({
    ...s,
    host: s.host?.trim(),
    port: Number(s.port) > 0 ? Number(s.port) : 9100,
    widthDots: Math.max(256, Math.min(576, Math.floor((Number(s.widthDots) || 384) / 8) * 8)),
  });

  const save = async () => {
    const n = normalized();
    await savePrinterSettings(n);
    setS(n);
    setMsg({ ok: true, text: "সেভ হয়েছে।" });
  };

  const testPrint = async () => {
    setBusy("test");
    setMsg(null);
    try {
      const n = normalized();
      await savePrinterSettings(n);
      setS(n);
      await printReceiptView(sheetRef.current, n);
      setMsg({ ok: true, text: "টেস্ট রসিদ পাঠানো হয়েছে।" });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || "প্রিন্ট হয়নি।" });
    } finally {
      setBusy("");
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={{ padding: 14, gap: 14 }}>
      <Text style={styles.title}>সেটিংস</Text>
      <Text style={styles.label}>প্রিন্টার</Text>

      <View style={styles.row}>
        {MODES.map((m) => (
          <Pressable key={m.key} onPress={() => update({ mode: m.key })} style={[styles.chip, s.mode === m.key && styles.chipOn]}>
            <Text style={[styles.chipText, s.mode === m.key && styles.chipTextOn]}>{m.label}</Text>
          </Pressable>
        ))}
      </View>

      {s.mode === "bluetooth" && (
        <View style={styles.card}>
          <Text style={styles.help}>
            প্রথমে ফোনের ব্লুটুথ সেটিংসে প্রিন্টারটি পেয়ার করুন (সাধারণত পিন ০০০০ বা ১২৩৪)। তারপর নিচে তালিকা দেখুন।
          </Text>
          {!!s.btName && <Text style={styles.selected}>বেছে নেওয়া: {s.btName}</Text>}
          <Pressable style={styles.secondaryBtn} onPress={scan} disabled={busy !== ""}>
            {busy === "scan" ? <ActivityIndicator color={COLORS.accent} /> : <Text style={styles.secondaryText}>পেয়ার করা প্রিন্টার দেখুন</Text>}
          </Pressable>
          {devices.map((d) => (
            <Pressable
              key={d.address}
              onPress={() => update({ btAddress: d.address, btName: d.name })}
              style={[styles.device, s.btAddress === d.address && styles.deviceOn]}
            >
              <Text style={styles.deviceName}>{d.name}</Text>
              <Text style={styles.deviceAddr}>{d.address}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {s.mode === "wifi" && (
        <View style={styles.card}>
          <Text style={styles.help}>প্রিন্টার ও ফোন একই ওয়াই-ফাইয়ে থাকতে হবে। প্রিন্টারের IP ঠিকানা তার সেলফ-টেস্ট স্লিপে পাওয়া যায়।</Text>
          <Text style={styles.label}>IP ঠিকানা</Text>
          <TextInput
            style={styles.input}
            value={s.host ?? ""}
            onChangeText={(v) => update({ host: v })}
            placeholder="192.168.0.50"
            keyboardType="numbers-and-punctuation"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={styles.label}>পোর্ট</Text>
          <TextInput
            style={styles.input}
            value={String(s.port ?? 9100)}
            onChangeText={(v) => update({ port: Number(v.replace(/[^0-9]/g, "")) || 0 })}
            keyboardType="number-pad"
          />
        </View>
      )}

      {s.mode !== "none" && (
        <View style={styles.card}>
          <Text style={styles.label}>প্রিন্ট প্রস্থ (ডট)</Text>
          <TextInput
            style={styles.input}
            value={String(s.widthDots)}
            onChangeText={(v) => update({ widthDots: Number(v.replace(/[^0-9]/g, "")) || 0 })}
            keyboardType="number-pad"
          />
          <Text style={styles.help}>৫৮ মিমি কাগজের প্রিন্টারে সাধারণত ৩৮৪ (প্রিন্ট এরিয়া ৪৮ মিমি)। লেখা কাটা গেলে কমিয়ে ৩৫২ বা ৩২০ করুন।</Text>
        </View>
      )}

      {msg && <Text style={[styles.msg, { color: msg.ok ? COLORS.green : COLORS.red }]}>{msg.text}</Text>}

      <View style={styles.row}>
        <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={save}>
          <Text style={styles.primaryText}>সেভ</Text>
        </Pressable>
        {s.mode !== "none" && (
          <Pressable style={[styles.secondaryBtn, { flex: 1 }]} onPress={testPrint} disabled={busy !== ""}>
            {busy === "test" ? <ActivityIndicator color={COLORS.accent} /> : <Text style={styles.secondaryText}>টেস্ট প্রিন্ট</Text>}
          </Pressable>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>অ্যাকাউন্ট</Text>
        <Text style={styles.help}>{user?.name} · {user?.email}</Text>
        <Pressable style={styles.dangerBtn} onPress={confirmSignOutEverywhere}>
          <Text style={styles.dangerText}>সব ডিভাইস থেকে লগআউট</Text>
        </Pressable>
      </View>

      {/* Drawn off-screen, photographed for the test print */}
      <View pointerEvents="none" collapsable={false} style={{ position: "absolute", left: -5000, top: 0 }}>
        <ReceiptSheet ref={sheetRef} receipt={SAMPLE} org={organization} widthDots={normalized().widthDots} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  title: { fontSize: 18, fontWeight: "800", color: COLORS.ink },
  row: { flexDirection: "row", gap: 8 },
  chip: { flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: COLORS.ruleStrong, backgroundColor: COLORS.surface, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipText: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
  chipTextOn: { color: COLORS.accentInk },
  card: { backgroundColor: COLORS.surface, borderRadius: 12, borderWidth: 1, borderColor: COLORS.rule, padding: 12, gap: 8 },
  help: { fontSize: 12, color: COLORS.ink3, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: "700", color: COLORS.ink2 },
  input: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: COLORS.ruleStrong, paddingHorizontal: 12, fontSize: 15, color: COLORS.ink, backgroundColor: COLORS.surface },
  selected: { fontSize: 13, fontWeight: "700", color: COLORS.green },
  device: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: COLORS.rule, padding: 10, backgroundColor: COLORS.well },
  deviceOn: { borderColor: COLORS.accent, backgroundColor: COLORS.accentSoft },
  deviceName: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
  deviceAddr: { fontSize: 11, color: COLORS.ink3 },
  primaryBtn: { minHeight: 48, borderRadius: 10, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center" },
  primaryText: { color: COLORS.accentInk, fontSize: 15, fontWeight: "800" },
  secondaryBtn: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: COLORS.accent, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.surface },
  secondaryText: { color: COLORS.accent, fontSize: 14, fontWeight: "800" },
  msg: { fontSize: 13, fontWeight: "700" },
  dangerBtn: { minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: COLORS.red, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.surface },
  dangerText: { color: COLORS.red, fontSize: 14, fontWeight: "800" },
});
