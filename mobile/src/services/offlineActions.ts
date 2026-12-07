import { withSnapshotLock } from "@/db/database";
import { enqueueMutation, loadSnapshot, saveSnapshot } from "@/db/database";
import { useSyncStore } from "@/services/syncEngine";
import type { LocalReceipt, Order } from "@/types/models";
import { generateIdempotencyKey } from "@/utils/format";

async function recordOfflineSale_impl(input: {
  items: Array<{ productId: string; name: string; unit: string; unitPrice: number; quantity: number }>;
  boxes?: Array<{ productId: string; quantity: number }>;
  discount: number;
  paid: number;
  accountId: string;
  paymentMethod: string;
  customerName?: string | null;
  contactId?: string | null;
}): Promise<LocalReceipt> {
  const key = generateIdempotencyKey("sale");
  const subtotal = input.items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
  const total = Math.max(0, subtotal - input.discount);
  const paid = Math.min(total, Math.max(0, input.paid));
  const due = Math.max(0, total - paid);
  const now = new Date().toISOString();

  await enqueueMutation(key, "CREATE_SALE", {
    customerName: input.customerName || null,
    contactId: input.contactId || null,
    discount: input.discount,
    paid,
    accountId: input.accountId,
    items: input.items.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    })),
    boxes: input.boxes || [],
  });

  // Optimistic local snapshot update
  const snap = await loadSnapshot();
  const itemQtyMap = new Map<string, number>();
  for (const i of input.items) {
    itemQtyMap.set(i.productId, (itemQtyMap.get(i.productId) || 0) + i.quantity);
  }
  for (const b of input.boxes || []) {
    itemQtyMap.set(b.productId, (itemQtyMap.get(b.productId) || 0) + b.quantity);
  }

  snap.products = snap.products.map((p) => {
    const dec = itemQtyMap.get(p.id);
    return dec ? { ...p, stockQty: Math.max(0, p.stockQty - dec) } : p;
  });
  snap.todaySummary = {
    ...snap.todaySummary,
    revenue: snap.todaySummary.revenue + total,
    collected: snap.todaySummary.collected + paid,
    due: snap.todaySummary.due + due,
    ordersCount: snap.todaySummary.ordersCount + 1,
  };
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();

  return {
    receiptNo: `LOCAL-${key.slice(-6).toUpperCase()}`,
    createdAt: now,
    customerName: input.customerName,
    items: input.items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice,
      lineTotal: i.unitPrice * i.quantity,
    })),
    subtotal,
    discount: input.discount,
    total,
    paid,
    due,
    paymentMethod: input.paymentMethod,
  };
}

async function recordOfflineExpense_impl(input: {
  amount: number;
  accountId: string;
  categoryId?: string | null;
  description: string;
}): Promise<void> {
  const key = generateIdempotencyKey("exp");
  await enqueueMutation(key, "CREATE_TX", {
    txType: "EXPENSE",
    amount: input.amount,
    accountId: input.accountId,
    categoryId: input.categoryId || null,
    description: input.description,
  });

  const snap = await loadSnapshot();
  snap.todaySummary = {
    ...snap.todaySummary,
    expenses: snap.todaySummary.expenses + input.amount,
  };
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();
}

async function createOfflineOrder_impl(input: {
  customerName: string;
  customerPhone: string;
  deliveryDate: string;
  advancePaid: number;
  accountId: string;
  notes?: string;
  items: Array<{ productId: string; productName: string; quantity: number; unitPrice: number }>;
}): Promise<void> {
  const key = generateIdempotencyKey("ord");
  await enqueueMutation(key, "CREATE_ORDER", {
    ...input,
    discount: 0,
  });

  const total = input.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const snap = await loadSnapshot();
  const localOrder: Order = {
    id: key,
    orderNo: `LOCAL-${key.slice(-5).toUpperCase()}`,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    deliveryDate: input.deliveryDate,
    total,
    advancePaid: input.advancePaid,
    dueBalance: Math.max(0, total - input.advancePaid),
    status: "PENDING",
    notes: input.notes || null,
    items: input.items.map((it, idx) => ({
      id: `${key}-${idx}`,
      ...it,
      lineTotal: it.quantity * it.unitPrice,
    })),
  };
  snap.orders = [localOrder, ...snap.orders];
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();
}

async function updateOfflineOrderStatus_impl(
  orderId: string,
  status: "CONFIRMED" | "IN_PREPARATION" | "READY" | "DELIVERED" | "CANCELLED"
): Promise<void> {
  const key = generateIdempotencyKey("ordst");
  await enqueueMutation(key, "UPDATE_ORDER_STATUS", { orderId, status });

  const snap = await loadSnapshot();
  snap.orders = snap.orders.map((o) => (o.id === orderId ? { ...o, status } : o));
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();
}

async function collectOfflineDue_impl(input: {
  contactId: string;
  amount: number;
  accountId: string;
  note?: string;
}): Promise<void> {
  const key = generateIdempotencyKey("due");
  await enqueueMutation(key, "COLLECT_DUE", input);

  const snap = await loadSnapshot();
  snap.contacts = snap.contacts.map((c) =>
    c.id === input.contactId ? { ...c, balance: Math.max(0, c.balance - input.amount) } : c
  );
  snap.todaySummary = {
    ...snap.todaySummary,
    collected: snap.todaySummary.collected + input.amount,
  };
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();
}

async function openOfflineDay_impl(note?: string): Promise<void> {
  const key = generateIdempotencyKey("day");
  const now = new Date().toISOString();
  await enqueueMutation(key, "OPEN_DAY", { note });

  const snap = await loadSnapshot();
  snap.daySession = {
    id: key,
    businessDate: now,
    status: "OPEN",
    openedAt: now,
  };
  await saveSnapshot(snap);
  await useSyncStore.getState().refreshLocal();
  useSyncStore.getState().syncNow();
}

// Every action runs inside the snapshot lock so quick successive entries cannot overwrite each other.
export const recordOfflineSale = (...args: Parameters<typeof recordOfflineSale_impl>) => withSnapshotLock(() => recordOfflineSale_impl(...args));
export const recordOfflineExpense = (...args: Parameters<typeof recordOfflineExpense_impl>) => withSnapshotLock(() => recordOfflineExpense_impl(...args));
export const createOfflineOrder = (...args: Parameters<typeof createOfflineOrder_impl>) => withSnapshotLock(() => createOfflineOrder_impl(...args));
export const updateOfflineOrderStatus = (...args: Parameters<typeof updateOfflineOrderStatus_impl>) => withSnapshotLock(() => updateOfflineOrderStatus_impl(...args));
export const collectOfflineDue = (...args: Parameters<typeof collectOfflineDue_impl>) => withSnapshotLock(() => collectOfflineDue_impl(...args));
export const openOfflineDay = (...args: Parameters<typeof openOfflineDay_impl>) => withSnapshotLock(() => openOfflineDay_impl(...args));
