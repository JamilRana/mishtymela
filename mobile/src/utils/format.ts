const BN_DIGITS = ["০", "১", "২", "৩", "৪", "৫", "৬", "৭", "৮", "৯"];

export function toBnDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatMoney(amount: number, bn = true): string {
  const rounded = Math.round(amount || 0).toLocaleString("en-US");
  return bn ? `৳ ${toBnDigits(rounded)}` : `৳ ${rounded}`;
}

export function formatQty(qty: number, unit: string, bn = true): string {
  if (unit === "kg" && qty < 1) {
    const grams = Math.round(qty * 1000);
    return bn ? `${toBnDigits(grams)} গ্রাম` : `${grams}g`;
  }
  const str = Number.isInteger(qty) ? String(qty) : qty.toFixed(2);
  return bn ? `${toBnDigits(str)} ${unit}` : `${str} ${unit}`;
}

export function generateIdempotencyKey(prefix = "mob"): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}
