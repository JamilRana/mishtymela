import type { LocalReceipt, OrganizationInfo } from "@/types/models";

const ESC = "\x1B";
const GS = "\x1D";

/**
 * Formats a sale receipt as both human-readable text (for preview/share)
 * and ESC/POS thermal printer byte commands (for 58mm/80mm Bluetooth printers).
 */
export function buildReceiptText(receipt: LocalReceipt, org: OrganizationInfo | null): string {
  const divider = "--------------------------------";
  const lines: string[] = [
    org?.name || "Mishty Mela",
    org?.address || "",
    org?.phone ? `Tel: ${org.phone}` : "",
    divider,
    `Receipt: ${receipt.receiptNo}`,
    `Date: ${new Date(receipt.createdAt).toLocaleString()}`,
    receipt.customerName ? `Customer: ${receipt.customerName}` : "Customer: Walk-in",
    divider,
    ...receipt.items.map(
      (it) =>
        `${it.name}\n  ${it.quantity} ${it.unit} x ${it.unitPrice.toFixed(0)} = ${it.lineTotal.toFixed(0)}`
    ),
    divider,
    `Subtotal:      ${receipt.subtotal.toFixed(0)}`,
    ...(receipt.discount > 0 ? [`Discount:     -${receipt.discount.toFixed(0)}`] : []),
    `TOTAL:         BDT ${receipt.total.toFixed(0)}`,
    `Paid (${receipt.paymentMethod}): ${receipt.paid.toFixed(0)}`,
    ...(receipt.due > 0 ? [`Due:           ${receipt.due.toFixed(0)}`] : []),
    divider,
    org?.receiptFooter || "Thank you for visiting!",
  ].filter(Boolean);

  return lines.join("\n");
}

export function buildEscPosPayload(receipt: LocalReceipt, org: OrganizationInfo | null): string {
  const text = buildReceiptText(receipt, org);
  const init = `${ESC}@`;
  const center = `${ESC}a\x01`;
  const left = `${ESC}a\x00`;
  const cut = `\n\n\n${GS}V\x42\x00`;
  return `${init}${center}${org?.name || "Mishty Mela"}\n${left}${text}${cut}`;
}
