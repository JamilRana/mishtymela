import React, { useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Plus, X } from "lucide-react-native";
import { useSyncStore } from "@/services/syncEngine";
import { createOfflineOrder, updateOfflineOrderStatus } from "@/services/offlineActions";
import { formatMoney, toBnDigits } from "@/utils/format";
import { COLORS } from "@/theme/tokens";

export function OrdersScreen() {
  const { snapshot } = useSyncStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [advance, setAdvance] = useState("");
  const [selectedProdId, setSelectedProdId] = useState(snapshot.products[0]?.id || "");
  const [qty, setQty] = useState("1");

  const handleCreate = async () => {
    const prod = snapshot.products.find((p) => p.id === selectedProdId) || snapshot.products[0];
    if (!customerName.trim() || !prod) return;
    const q = Math.max(0.25, Number(qty) || 1);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await createOfflineOrder({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || "01700000000",
      deliveryDate: tomorrow,
      advancePaid: Number(advance) || 0,
      accountId: snapshot.accounts[0]?.id || "",
      items: [
        {
          productId: prod.id,
          productName: prod.name,
          quantity: q,
          unitPrice: prod.sellingPrice,
        },
      ],
    });
    setCustomerName("");
    setCustomerPhone("");
    setAdvance("");
    setQty("1");
    setModalOpen(false);
  };

  return (
    <View style={styles.root}>
      <View style={styles.topRow}>
        <Text style={styles.title}>চলমান অর্ডারসমূহ ({toBnDigits(snapshot.orders.length)})</Text>
        <Pressable style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Plus size={16} color={COLORS.accentInk} />
          <Text style={styles.newBtnText}>নতুন অর্ডার</Text>
        </Pressable>
      </View>

      <FlatList
        data={snapshot.orders}
        keyExtractor={(o) => o.id}
        contentContainerStyle={{ padding: 14, gap: 10 }}
        ListEmptyComponent={
          <Text style={styles.empty}>কোনো চলমান প্রি-অর্ডার নেই।</Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.orderNo}>{item.orderNo}</Text>
                <Text style={styles.custName}>{item.customerName}</Text>
                <Text style={styles.phone}>{item.customerPhone}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.total}>{formatMoney(item.total)}</Text>
                <Text style={styles.due}>বাকি: {formatMoney(item.dueBalance)}</Text>
                <Text style={styles.badge}>{item.status}</Text>
              </View>
            </View>

            <View style={styles.actions}>
              {item.status === "PENDING" && (
                <Pressable
                  style={styles.actBtn}
                  onPress={() => updateOfflineOrderStatus(item.id, "READY")}
                >
                  <Text style={styles.actText}>প্রস্তুত (Ready)</Text>
                </Pressable>
              )}
              {item.status !== "DELIVERED" && item.status !== "CANCELLED" && (
                <Pressable
                  style={[styles.actBtn, { backgroundColor: COLORS.greenSoft }]}
                  onPress={() => updateOfflineOrderStatus(item.id, "DELIVERED")}
                >
                  <Text style={[styles.actText, { color: COLORS.green }]}>ডেলিভারি সম্পন্ন</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
      />

      <Modal visible={modalOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.title}>নতুন প্রি-অর্ডার</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={20} color={COLORS.ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <TextInput
                style={styles.input}
                placeholder="কাস্টমারের নাম"
                value={customerName}
                onChangeText={setCustomerName}
              />
              <TextInput
                style={styles.input}
                placeholder="মোবাইল নম্বর"
                keyboardType="phone-pad"
                value={customerPhone}
                onChangeText={setCustomerPhone}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {snapshot.products.filter((p) => p.isSellable).slice(0, 12).map((p) => (
                  <Pressable
                    key={p.id}
                    style={[styles.prodPill, selectedProdId === p.id && styles.prodPillActive]}
                    onPress={() => setSelectedProdId(p.id)}
                  >
                    <Text
                      style={[
                        styles.prodPillText,
                        selectedProdId === p.id && { color: COLORS.accentInk },
                      ]}
                    >
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="পরিমাণ"
                  keyboardType="numeric"
                  value={qty}
                  onChangeText={setQty}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="অগ্রিম (৳)"
                  keyboardType="numeric"
                  value={advance}
                  onChangeText={setAdvance}
                />
              </View>
              <Pressable style={styles.saveBtn} onPress={handleCreate}>
                <Text style={styles.saveBtnText}>অর্ডার সেভ করুন</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    paddingBottom: 4,
  },
  title: { fontSize: 16, fontWeight: "800", color: COLORS.ink },
  newBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  newBtnText: { color: COLORS.accentInk, fontSize: 12, fontWeight: "700" },
  empty: { textAlign: "center", color: COLORS.ink3, marginTop: 40, fontSize: 13 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 14,
    gap: 10,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between" },
  orderNo: { fontSize: 11, fontFamily: "monospace", color: COLORS.ink3 },
  custName: { fontSize: 14, fontWeight: "800", color: COLORS.ink, marginTop: 2 },
  phone: { fontSize: 12, color: COLORS.ink2, marginTop: 2 },
  total: { fontSize: 15, fontWeight: "800", color: COLORS.ink },
  due: { fontSize: 12, color: COLORS.red, fontWeight: "700", marginTop: 2 },
  badge: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.accent,
    backgroundColor: COLORS.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  actions: { flexDirection: "row", gap: 8, borderTopWidth: 1, borderColor: COLORS.rule, paddingTop: 10 },
  actBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: COLORS.well,
    alignItems: "center",
    justifyContent: "center",
  },
  actText: { fontSize: 12, fontWeight: "700", color: COLORS.ink },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: "80%",
    gap: 12,
  },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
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
  prodPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.well,
    borderWidth: 1,
    borderColor: COLORS.rule,
  },
  prodPillActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  prodPillText: { fontSize: 12, fontWeight: "600", color: COLORS.ink2 },
  saveBtn: {
    height: 46,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  saveBtnText: { color: COLORS.accentInk, fontSize: 14, fontWeight: "700" },
});
