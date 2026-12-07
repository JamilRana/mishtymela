import React, { forwardRef } from "react";
import { PixelRatio, Text, View, type TextStyle } from "react-native";
import type { LocalReceipt, OrganizationInfo } from "@/types/models";
import { formatMoney, formatQty, toBnDigits } from "@/utils/format";

/** The native view type of the receipt (React Native 0.88 types View as a function component). */
export type SheetRef = React.ElementRef<typeof View>;

interface Props {
  receipt: LocalReceipt;
  org: OrganizationInfo | null;
  /** Printer width in dots (384 for 58 mm paper). */
  widthDots: number;
}

function stamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return toBnDigits(`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`);
}

/**
 * The receipt as it will be printed. It is drawn at exactly one screen pixel per printer dot
 * (sizes are divided by the pixel ratio), then photographed and sent to the printer as a picture,
 * which is the only way a thermal printer can print Bengali text.
 */
export const ReceiptSheet = forwardRef<SheetRef, Props>(({ receipt, org, widthDots }, ref) => {
  const px = (n: number) => n / PixelRatio.get();
  const base: TextStyle = { color: "#000", fontSize: px(22), lineHeight: px(30) };
  const bold: TextStyle = { ...base, fontWeight: "700" };
  const T = ({ style, children }: { style?: TextStyle; children: React.ReactNode }) => (
    <Text allowFontScaling={false} style={[base, style]}>
      {children}
    </Text>
  );
  const Row = ({ left, right, strong }: { left: string; right: string; strong?: boolean }) => (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: px(8) }}>
      <T style={strong ? bold : undefined}>{left}</T>
      <T style={strong ? bold : undefined}>{right}</T>
    </View>
  );
  const rule = <View style={{ height: px(2), backgroundColor: "#000", marginVertical: px(8) }} />;

  return (
    <View ref={ref} collapsable={false} style={{ width: widthDots / PixelRatio.get(), backgroundColor: "#fff", padding: px(8) }}>
      <T style={{ ...bold, fontSize: px(32), lineHeight: px(42), textAlign: "center" }}>{org?.name || "মিষ্টি মেলা"}</T>
      {!!org?.address && <T style={{ textAlign: "center", fontSize: px(20) }}>{org.address}</T>}
      {!!org?.phone && <T style={{ textAlign: "center", fontSize: px(20) }}>ফোন: {toBnDigits(org.phone)}</T>}
      {rule}
      <T>রসিদ: {receipt.receiptNo}</T>
      <T>তারিখ: {stamp(receipt.createdAt)}</T>
      <T>ক্রেতা: {receipt.customerName || "সাধারণ ক্রেতা"}</T>
      {rule}
      {receipt.items.map((it, i) => (
        <View key={i} style={{ marginBottom: px(6) }}>
          <T style={bold}>{it.name}</T>
          <T style={{ textAlign: "right" }}>
            {formatQty(it.quantity, it.unit)} × {formatMoney(it.unitPrice)} = {formatMoney(it.lineTotal)}
          </T>
        </View>
      ))}
      {rule}
      <Row left="মোট" right={formatMoney(receipt.subtotal)} />
      {receipt.discount > 0 && <Row left="ছাড়" right={`-${formatMoney(receipt.discount)}`} />}
      <Row strong left="সর্বমোট" right={formatMoney(receipt.total)} />
      <Row left={`পরিশোধ (${receipt.paymentMethod})`} right={formatMoney(receipt.paid)} />
      {receipt.due > 0 && <Row strong left="বাকি" right={formatMoney(receipt.due)} />}
      {rule}
      <T style={{ textAlign: "center" }}>{org?.receiptFooter || "ধন্যবাদ, আবার আসবেন!"}</T>
      <View style={{ height: px(16) }} />
    </View>
  );
});
ReceiptSheet.displayName = "ReceiptSheet";
