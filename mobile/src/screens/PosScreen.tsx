import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Minus, Plus, Printer, ScanQrCode, Search, ShoppingBag, X } from "lucide-react-native";
import { QrScannerModal } from "@/components/QrScannerModal";
import { useSyncStore } from "@/services/syncEngine";
import { useCartStore } from "@/stores/cartStore";
import { useAuthStore } from "@/stores/authStore";
import { recordOfflineSale } from "@/services/offlineActions";
import { buildReceiptText } from "@/services/escpos";
import { ReceiptSheet, type SheetRef } from "@/printing/ReceiptSheet";
import { loadPrinterSettings, printReceiptView } from "@/printing/printerService";
import { formatMoney, formatQty, toBnDigits } from "@/utils/format";
import type { LocalReceipt } from "@/types/models";
import { COLORS } from "@/theme/tokens";

export function PosScreen() {
  const { snapshot } = useSyncStore();
  const { organization } = useAuthStore();
  const cart = useCartStore();

  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("ALL");
  const [cartOpen, setCartOpen] = useState(false);
  const [receipt, setReceipt] = useState<LocalReceipt | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [printWidth, setPrintWidth] = useState(384);
  const receiptSheetRef = useRef<SheetRef>(null);

  useEffect(() => {
    if (receipt) void loadPrinterSettings().then((s) => setPrintWidth(s.widthDots));
  }, [receipt]);

  const sellableProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.products.filter((p) => {
      if (!p.isSellable || p.productType === "RAW_MATERIAL") return false;
      if (selectedCat !== "ALL" && p.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    });
  }, [snapshot.products, query, selectedCat]);

  /** Adds the product whose barcode or SKU matches exactly. Used by the camera (QR) and by Bluetooth/USB scanners that type the code. */
  const addByCode = (raw: string): { ok: boolean; message: string } => {
    const code = raw.trim().toLowerCase();
    const product = snapshot.products.find(
      (p) =>
        p.isSellable &&
        p.productType !== "RAW_MATERIAL" &&
        ((p.barcode && p.barcode.toLowerCase() === code) || p.sku.toLowerCase() === code)
    );
    if (!product) return { ok: false, message: `কোড ${raw.trim()} পাওয়া যায়নি` };
    cart.addItem(product);
    return {
      ok: true,
      message: product.stockQty <= 0 ? `${product.name} যোগ হয়েছে (স্টক শূন্য দেখাচ্ছে)` : `${product.name} যোগ হয়েছে`,
    };
  };

  const activeAccount =
    snapshot.accounts.find((a) => a.id === cart.accountId) || snapshot.accounts[0];

  const subtotal = cart.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const total = Math.max(0, subtotal - cart.discount);
  const effectivePaid = cart.paid === null ? total : cart.paid;
  const due = Math.max(0, total - effectivePaid);
  const change = Math.max(0, effectivePaid - total);

  const handleCheckout = async () => {
    if (cart.items.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      const rec = await recordOfflineSale({
        items: cart.items,
        discount: cart.discount,
        paid: Math.min(total, effectivePaid),
        accountId: activeAccount?.id || "",
        paymentMethod: activeAccount?.name || "Cash",
        customerName: cart.customerName || null,
        contactId: cart.contactId,
      });
      cart.clear();
      setCartOpen(false);
      setReceipt(rec);
    } finally {
      setSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (!receipt) return;
    const text = buildReceiptText(receipt, organization);
    await Share.share({ message: text });
  };

  const handlePrint = async () => {
    if (!receipt || printing) return;
    const settings = await loadPrinterSettings();
    if (settings.mode === "none") {
      Alert.alert(
        "প্রিন্টার সেট করা নেই",
        "‘সেটিংস’ ট্যাব থেকে ব্লুটুথ বা ওয়াই-ফাই প্রিন্টার বেছে নিন। এখন টেক্সট শেয়ার করবেন?",
        [
          { text: "না", style: "cancel" },
          { text: "শেয়ার", onPress: () => void handleShare() },
        ]
      );
      return;
    }
    setPrinting(true);
    try {
      await printReceiptView(receiptSheetRef.current, settings);
    } catch (e: any) {
      Alert.alert("প্রিন্ট হয়নি", e?.message || "প্রিন্টার চালু আছে কি না দেখুন, তারপর আবার চেষ্টা করুন।");
    } finally {
      setPrinting(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Search size={16} color={COLORS.ink3} />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => {
            if (addByCode(query).ok) setQuery(""); // a scanner that types the code and presses Enter adds the item
          }}
          returnKeyType="search"
          placeholder="মিষ্টি বা SKU খুঁজুন..."
          placeholderTextColor={COLORS.ink3}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} accessibilityLabel="Clear search">
            <X size={16} color={COLORS.ink3} />
          </Pressable>
        )}
        <Pressable onPress={() => setScanOpen(true)} accessibilityLabel="QR স্ক্যান" hitSlop={8}>
          <ScanQrCode size={22} color={COLORS.accent} />
        </Pressable>
      </View>

      {/* Category Filter Strip */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.catScroll}
        contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}
      >
        <Pressable
          style={[styles.chip, selectedCat === "ALL" && styles.chipActive]}
          onPress={() => setSelectedCat("ALL")}
        >
          <Text style={[styles.chipText, selectedCat === "ALL" && styles.chipTextActive]}>
            সকল
          </Text>
        </Pressable>
        {snapshot.categories.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.chip, selectedCat === c.id && styles.chipActive]}
            onPress={() => setSelectedCat(c.id)}
          >
            <Text style={[styles.chipText, selectedCat === c.id && styles.chipTextActive]}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Product Grid */}
      <FlatList
        data={sellableProducts}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.gridContent}
        columnWrapperStyle={{ gap: 10 }}
        renderItem={({ item }) => (
          <Pressable
            style={styles.productCard}
            onPress={() => cart.addItem(item)}
          >
            <Text style={styles.prodName} numberOfLines={2}>
              {item.name}
            </Text>
            <View style={styles.prodFooter}>
              <Text style={styles.prodPrice}>
                {formatMoney(item.sellingPrice)}/{item.unit}
              </Text>
              <Text
                style={[
                  styles.prodStock,
                  item.stockQty <= item.reorderLevel && { color: COLORS.red },
                ]}
              >
                {toBnDigits(item.stockQty)}
              </Text>
            </View>
          </Pressable>
        )}
      />

      {/* Sticky Bottom Cart Bar */}
      {cart.items.length > 0 && (
        <View style={styles.bottomBar}>
          <View>
            <Text style={styles.bottomCount}>{toBnDigits(cart.items.length)}টি আইটেম</Text>
            <Text style={styles.bottomTotal}>{formatMoney(total)}</Text>
          </View>
          <Pressable style={styles.openCartBtn} onPress={() => setCartOpen(true)}>
            <ShoppingBag size={16} color={COLORS.accentInk} />
            <Text style={styles.openCartText}>কার্ট ও পেমেন্ট</Text>
          </Pressable>
        </View>
      )}

      {/* Cart & Checkout Sheet Modal */}
      <Modal visible={cartOpen} animationType="slide" onRequestClose={() => setCartOpen(false)}>
        <View style={styles.modalRoot}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>বর্তমান রসিদ ({toBnDigits(cart.items.length)})</Text>
            <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Pressable onPress={() => cart.clear()}>
                <Text style={{ color: COLORS.red, fontSize: 13, fontWeight: "700" }}>খালি করুন</Text>
              </Pressable>
              <Pressable onPress={() => setCartOpen(false)} style={{ padding: 4 }}>
                <X size={22} color={COLORS.ink} />
              </Pressable>
            </View>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12, gap: 8 }}>
            {cart.items.map((it) => (
              <View key={it.productId} style={styles.cartItem}>
                <View style={styles.cartItemTop}>
                  <Text style={styles.cartItemName} numberOfLines={1}>
                    {it.name}
                  </Text>
                  <Text style={styles.cartItemTotal}>
                    {formatMoney(it.unitPrice * it.quantity)}
                  </Text>
                </View>

                <View style={styles.cartItemControls}>
                  <View style={styles.stepper}>
                    <Pressable
                      style={styles.stepBtn}
                      onPress={() =>
                        cart.updateQty(
                          it.productId,
                          it.unit === "kg"
                            ? Math.round((it.quantity - 0.25) * 1000) / 1000
                            : it.quantity - 1
                        )
                      }
                    >
                      <Minus size={15} color={COLORS.ink} />
                    </Pressable>
                    <Text style={styles.qtyText}>{formatQty(it.quantity, it.unit)}</Text>
                    <Pressable
                      style={styles.stepBtn}
                      onPress={() =>
                        cart.updateQty(
                          it.productId,
                          it.unit === "kg"
                            ? Math.round((it.quantity + 0.25) * 1000) / 1000
                            : it.quantity + 1
                        )
                      }
                    >
                      <Plus size={15} color={COLORS.ink} />
                    </Pressable>
                  </View>

                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {(it.unit === "kg" ? [0.25, 0.5, 1] : [1, 2, 5]).map((val) => (
                      <Pressable
                        key={val}
                        style={[styles.qChip, it.quantity === val && styles.qChipActive]}
                        onPress={() => cart.updateQty(it.productId, val)}
                      >
                        <Text
                          style={[
                            styles.qChipText,
                            it.quantity === val && { color: COLORS.accentInk },
                          ]}
                        >
                          {it.unit === "kg"
                            ? val < 1
                              ? `${toBnDigits(val * 1000)}গ্রা`
                              : "১কেজি"
                            : toBnDigits(val)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </View>
            ))}
          </ScrollView>

          {/* Compact Zero-Scroll Checkout Dock */}
          <View style={styles.checkoutDock}>
            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dockLabel}>ছাড় (মোট: {formatMoney(subtotal)})</Text>
                <TextInput
                  style={styles.dockInput}
                  keyboardType="numeric"
                  value={cart.discount === 0 ? "" : String(cart.discount)}
                  onChangeText={(v) => cart.setDiscount(Number(v) || 0)}
                  placeholder="0"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dockLabel}>কাস্টমার (ঐচ্ছিক)</Text>
                <TextInput
                  style={styles.dockInput}
                  value={cart.customerName}
                  onChangeText={cart.setCustomerName}
                  placeholder="ওয়াক-ইন"
                />
              </View>
            </View>

            <View style={styles.payRow}>
              {snapshot.accounts.slice(0, 3).map((acc) => {
                const selected = activeAccount?.id === acc.id;
                return (
                  <Pressable
                    key={acc.id}
                    style={[styles.payPill, selected && styles.payPillActive]}
                    onPress={() => cart.setAccountId(acc.id)}
                  >
                    <Text
                      style={[styles.payPillText, selected && { color: COLORS.accentInk }]}
                      numberOfLines={1}
                    >
                      {acc.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.twoCol}>
              <View style={{ flex: 1 }}>
                <Text style={styles.dockLabel}>নগদ জমা</Text>
                <TextInput
                  style={styles.dockInput}
                  keyboardType="numeric"
                  value={cart.paid === null ? "" : String(cart.paid)}
                  onChangeText={(v) => cart.setPaid(v === "" ? null : Number(v) || 0)}
                  placeholder={String(total)}
                />
              </View>
              <View style={{ flex: 1, justifyContent: "flex-end" }}>
                {change > 0 && <Text style={styles.changeText}>ফেরত: {formatMoney(change)}</Text>}
                {due > 0 && <Text style={styles.dueText}>বাকি: {formatMoney(due)}</Text>}
              </View>
            </View>

            <Pressable
              style={[styles.completeBtn, submitting && { opacity: 0.6 }]}
              onPress={handleCheckout}
              disabled={submitting}
            >
              <Text style={styles.completeBtnText}>বিক্রি সম্পন্ন করুন</Text>
              <Text style={styles.completeBtnTotal}>{formatMoney(total)}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Receipt Preview & Print Modal */}
      <Modal visible={receipt !== null} transparent animationType="fade">
        <View style={styles.receiptBackdrop}>
          <View style={styles.receiptCard}>
            <Text style={styles.receiptHeading}>রসিদ প্রস্তুত</Text>
            <ScrollView style={{ maxHeight: 300 }}>
              <Text style={styles.receiptMono}>
                {receipt ? buildReceiptText(receipt, organization) : ""}
              </Text>
            </ScrollView>
            <View style={styles.receiptActions}>
              <Pressable style={[styles.printBtn, printing && { opacity: 0.6 }]} onPress={handlePrint} disabled={printing}>
                <Printer size={16} color={COLORS.accentInk} />
                <Text style={styles.printBtnText}>{printing ? "প্রিন্ট হচ্ছে..." : "প্রিন্ট"}</Text>
              </Pressable>
              <Pressable style={styles.doneBtn} onPress={handleShare}>
                <Text style={styles.doneBtnText}>শেয়ার</Text>
              </Pressable>
              <Pressable style={styles.doneBtn} onPress={() => setReceipt(null)}>
                <Text style={styles.doneBtnText}>নতুন বিক্রি</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <QrScannerModal visible={scanOpen} onClose={() => setScanOpen(false)} onCode={addByCode} />

      {/* The receipt as it prints (drawn off-screen, photographed, sent to the printer) */}
      {receipt && (
        <View pointerEvents="none" collapsable={false} style={{ position: "absolute", left: -5000, top: 0 }}>
          <ReceiptSheet ref={receiptSheetRef} receipt={receipt} org={organization} widthDots={printWidth} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    margin: 14,
    marginBottom: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.rule,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 15, color: COLORS.ink },
  catScroll: { maxHeight: 52, marginBottom: 8 },
  chip: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.rule,
    justifyContent: "center",
  },
  chipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  chipText: { fontSize: 12, fontWeight: "600", color: COLORS.ink2 },
  chipTextActive: { color: COLORS.accentInk },
  gridContent: { padding: 14, paddingTop: 4, gap: 10, paddingBottom: 90 },
  productCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.rule,
    borderRadius: 12,
    padding: 12,
    minHeight: 88,
    justifyContent: "space-between",
  },
  prodName: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  prodFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  prodPrice: { fontSize: 13, fontWeight: "800", color: COLORS.accent },
  prodStock: { fontSize: 11, fontWeight: "700", color: COLORS.ink3 },
  bottomBar: {
    position: "absolute",
    bottom: 12,
    left: 14,
    right: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    elevation: 4,
  },
  bottomCount: { fontSize: 11, color: COLORS.ink3, fontWeight: "600" },
  bottomTotal: { fontSize: 18, fontWeight: "800", color: COLORS.ink },
  openCartBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  openCartText: { color: COLORS.accentInk, fontSize: 13, fontWeight: "700" },
  modalRoot: { flex: 1, backgroundColor: COLORS.bg },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.rule,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: COLORS.ink },
  cartItem: {
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.rule,
    padding: 10,
    gap: 8,
  },
  cartItemTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cartItemName: { fontSize: 13, fontWeight: "700", color: COLORS.ink, flex: 1, marginRight: 8 },
  cartItemTotal: { fontSize: 14, fontWeight: "800", color: COLORS.ink },
  cartItemControls: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    backgroundColor: COLORS.well,
    alignItems: "center",
    justifyContent: "center",
  },
  qtyText: { fontSize: 12, fontWeight: "700", color: COLORS.ink, minWidth: 52, textAlign: "center" },
  qChip: {
    height: 44,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.rule,
    backgroundColor: COLORS.well,
    justifyContent: "center",
  },
  qChipActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  qChipText: { fontSize: 11, fontWeight: "700", color: COLORS.ink2 },
  checkoutDock: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderColor: COLORS.ruleStrong,
    padding: 12,
    gap: 10,
  },
  twoCol: { flexDirection: "row", gap: 10 },
  dockLabel: { fontSize: 11, fontWeight: "600", color: COLORS.ink3, marginBottom: 4 },
  dockInput: {
    height: 44,
    backgroundColor: COLORS.well,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 15,
    color: COLORS.ink,
  },
  payRow: { flexDirection: "row", gap: 8 },
  payPill: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.rule,
    backgroundColor: COLORS.well,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  payPillActive: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  payPillText: { fontSize: 12, fontWeight: "700", color: COLORS.ink2 },
  changeText: { fontSize: 13, fontWeight: "800", color: COLORS.green, paddingBottom: 8 },
  dueText: { fontSize: 13, fontWeight: "800", color: COLORS.red, paddingBottom: 8 },
  completeBtn: {
    height: 48,
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  completeBtnText: { color: COLORS.accentInk, fontSize: 14, fontWeight: "700" },
  completeBtnTotal: { color: COLORS.accentInk, fontSize: 17, fontWeight: "900" },
  receiptBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    padding: 20,
  },
  receiptCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  receiptHeading: { fontSize: 16, fontWeight: "800", color: COLORS.ink },
  receiptMono: {
    fontFamily: "monospace",
    fontSize: 12,
    color: COLORS.ink,
    backgroundColor: COLORS.well,
    padding: 12,
    borderRadius: 10,
  },
  receiptActions: { flexDirection: "row", gap: 10 },
  printBtn: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  printBtnText: { color: COLORS.accentInk, fontSize: 13, fontWeight: "700" },
  doneBtn: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.well,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.ruleStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: { color: COLORS.ink, fontSize: 13, fontWeight: "700" },
});
