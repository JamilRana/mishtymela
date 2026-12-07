import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma, TX_OPTIONS } from "@/lib/prisma";
import { requireMobileAuth } from "@/lib/auth";
import { getDhakaDateOnly } from "@/modules/treasury/sessions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Role = "OWNER" | "ADMIN" | "MANAGER" | "CASHIER" | "STAFF";
type Tx = Prisma.TransactionClient;

const MANAGERS: Role[] = ["OWNER", "ADMIN", "MANAGER"];
const MONEY_ADMINS: Role[] = ["OWNER", "ADMIN"];
const ORDER_STATUSES = ["CONFIRMED", "IN_PREPARATION", "READY", "DELIVERED", "CANCELLED"];
const MAX_MUTATIONS = 200;

type MutationInput =
  | {
      idempotencyKey: string;
      type: "CREATE_SALE";
      createdAt?: string;
      payload: {
        customerName?: string | null;
        contactId?: string | null;
        discount?: number;
        paid: number;
        accountId: string;
        items: Array<{ productId: string; quantity: number; unitPrice: number }>;
        boxes?: Array<{ productId: string; quantity: number }>;
      };
    }
  | {
      idempotencyKey: string;
      type: "CREATE_TX";
      createdAt?: string;
      payload: { txType: "INCOME" | "EXPENSE"; amount: number; accountId: string; categoryId?: string | null; description?: string };
    }
  | {
      idempotencyKey: string;
      type: "CREATE_ORDER";
      createdAt?: string;
      payload: {
        customerName: string;
        customerPhone: string;
        deliveryDate: string;
        discount?: number;
        advancePaid?: number;
        accountId?: string;
        notes?: string;
        items: Array<{ productId: string; productName: string; quantity: number; unitPrice: number }>;
      };
    }
  | {
      idempotencyKey: string;
      type: "UPDATE_ORDER_STATUS";
      createdAt?: string;
      payload: { orderId: string; status: string };
    }
  | {
      idempotencyKey: string;
      type: "COLLECT_DUE";
      createdAt?: string;
      payload: { contactId: string; amount: number; accountId: string; note?: string };
    }
  | { idempotencyKey: string; type: "OPEN_DAY"; createdAt?: string; payload: { note?: string } };

/** A permanent business-rule rejection: retrying the same mutation will never succeed. */
class Reject extends Error {}

type Result = {
  idempotencyKey: string;
  status: "synced" | "already_synced" | "error";
  refNo?: string;
  error?: string;
  permanent?: boolean;
};

function amount(v: unknown, label: string, allowZero = true): number {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n < 0 || n > 100_000_000 || (!allowZero && n === 0)) throw new Reject(`${label} is invalid`);
  return Math.round(n * 100) / 100;
}

function quantity(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0 || n > 100_000) throw new Reject("Quantity is invalid");
  return Math.round(n * 1000) / 1000;
}

function text(v: unknown, label: string, max = 200): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > max) throw new Reject(`${label} is invalid`);
  return s;
}

function need(role: Role, allowed: Role[]) {
  if (!allowed.includes(role)) throw new Reject("Your role is not allowed to do this");
}

/**
 * Accounting time for an offline entry: the phone's time, but never in the future and never inside a
 * closed period. A sale that syncs after the day was closed is posted at the start of the open period.
 */
async function postingTime(tx: Tx, orgId: string, clientIso?: string): Promise<Date> {
  const now = new Date();
  let t = clientIso ? new Date(clientIso) : now;
  if (Number.isNaN(t.getTime()) || t > now) t = now;
  const org = await tx.organization.findUnique({ where: { id: orgId }, select: { booksClosedThrough: true } });
  const cutoff = org?.booksClosedThrough;
  if (cutoff && t <= cutoff) t = new Date(cutoff.getTime() + 1000);
  return t > now ? now : t;
}

async function validAccount(tx: Tx, orgId: string, accountId: unknown): Promise<string> {
  const acc =
    typeof accountId === "string"
      ? await tx.account.findFirst({
          where: { id: accountId, organizationId: orgId, active: true, type: { not: "OWNER" } },
          select: { id: true },
        })
      : null;
  if (!acc) throw new Reject("Payment account is not valid");
  return acc.id;
}

async function lockProducts(tx: Tx, orgId: string, ids: string[]) {
  // Sorted order prevents deadlocks between two phones syncing at the same time.
  for (const id of [...new Set(ids)].sort()) {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id} AND "organizationId" = ${orgId} FOR UPDATE`;
  }
}

/** Cashiers sell at the shop's prices only; managers may override. */
function priceFor(role: Role, prod: { sellingPrice: Prisma.Decimal; wholesalePrice?: Prisma.Decimal | null }, client: unknown): number {
  const selling = Number(prod.sellingPrice);
  const c = Number(client);
  if (MANAGERS.includes(role)) return Number.isFinite(c) && c >= 0 ? Math.round(c * 100) / 100 : selling;
  if (!Number.isFinite(c) || c === selling) return selling;
  if (prod.wholesalePrice != null && c === Number(prod.wholesalePrice)) return Number(prod.wholesalePrice);
  throw new Reject("This price is not allowed for your role");
}

export async function POST(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    const orgId = session.organizationId;
    const role = session.role as Role;
    const body = await req.json().catch(() => ({}));
    const mutations: MutationInput[] = Array.isArray(body.mutations) ? body.mutations.slice(0, MAX_MUTATIONS) : [];
    const results: Result[] = [];

    for (const m of mutations) {
      if (!m?.idempotencyKey || typeof m.idempotencyKey !== "string" || !m?.type) {
        results.push({ idempotencyKey: String(m?.idempotencyKey ?? "unknown"), status: "error", error: "Invalid mutation envelope", permanent: true });
        continue;
      }
      const key = m.idempotencyKey;

      try {
        if (m.type === "CREATE_SALE") {
          const existing = await prisma.sale.findUnique({ where: { idempotencyKey: key }, select: { invoiceNo: true } });
          if (existing) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: existing.invoiceNo });
            continue;
          }

          const p = m.payload;
          if (!Array.isArray(p?.items) || p.items.length === 0 || p.items.length > 200) throw new Reject("Sale has no items");

          const out = await prisma.$transaction(async (tx) => {
            const when = await postingTime(tx, orgId, m.createdAt);
            const boxes = (Array.isArray(p.boxes) ? p.boxes : []).filter((b) => Number(b?.quantity) > 0);
            await lockProducts(tx, orgId, [...p.items.map((i) => i.productId), ...boxes.map((b) => b.productId)]);

            const seq = await tx.invoiceSequence.upsert({
              where: { organizationId: orgId },
              create: { organizationId: orgId, lastNo: 1 },
              update: { lastNo: { increment: 1 } },
            });
            const invoiceNo = `INV-${String(seq.lastNo).padStart(6, "0")}`;

            let subtotal = 0;
            let wentNegative = false;
            const lines: Array<{ productId: string; productName: string; quantity: number; unitPrice: number; unitCost: Prisma.Decimal; lineTotal: number }> = [];

            for (const item of p.items) {
              const qty = quantity(item.quantity);
              const prod = await tx.product.findFirst({ where: { id: item.productId, organizationId: orgId, active: true } });
              if (!prod) throw new Reject("A product in this sale no longer exists");
              const price = priceFor(role, prod as any, item.unitPrice);
              const lineTotal = Math.round(qty * price * 100) / 100;
              subtotal += lineTotal;
              lines.push({ productId: prod.id, productName: prod.name, quantity: qty, unitPrice: price, unitCost: prod.avgCost, lineTotal });

              // The customer already walked out with the goods, so the sale is recorded even if stock is short.
              const updated = await tx.product.update({ where: { id: prod.id }, data: { stockQty: { decrement: qty } } });
              if (updated.stockQty.lt(0)) wentNegative = true;
              await tx.stockMovement.create({
                data: {
                  organizationId: orgId, productId: prod.id, type: "SALE", quantityDelta: -qty, unitCost: prod.avgCost,
                  balanceAfter: updated.stockQty, refType: "SALE",
                  note: `Mobile POS ${invoiceNo}${updated.stockQty.lt(0) ? " (stock went negative: check count)" : ""}`,
                  createdById: session.userId, createdAt: when,
                },
              });
            }

            for (const box of boxes) {
              const qty = quantity(box.quantity);
              const boxProd = await tx.product.findFirst({ where: { id: box.productId, organizationId: orgId } });
              if (!boxProd) continue;
              const updatedBox = await tx.product.update({ where: { id: boxProd.id }, data: { stockQty: { decrement: qty } } });
              await tx.stockMovement.create({
                data: {
                  organizationId: orgId, productId: boxProd.id, type: "SALE", quantityDelta: -qty, unitCost: boxProd.avgCost,
                  balanceAfter: updatedBox.stockQty, refType: "SALE_BOX", note: `Packaging ${invoiceNo}`,
                  createdById: session.userId, createdAt: when,
                },
              });
            }

            subtotal = Math.round(subtotal * 100) / 100;
            const discount = amount(p.discount, "Discount");
            if (discount > subtotal) throw new Reject("Discount is larger than the bill");
            const total = Math.round((subtotal - discount) * 100) / 100;
            const paid = Math.min(total, amount(p.paid, "Payment"));
            const due = Math.round((total - paid) * 100) / 100;

            let accountId: string | null = null;
            if (paid > 0) accountId = await validAccount(tx, orgId, p.accountId);

            let contactId: string | null = null;
            if (due > 0) {
              // A credit sale must name a customer, otherwise the money owed would be lost.
              const contact = typeof p.contactId === "string"
                ? await tx.contact.findFirst({ where: { id: p.contactId, organizationId: orgId, active: true }, select: { id: true } })
                : null;
              if (!contact) throw new Reject("A credit sale needs a valid customer");
              contactId = contact.id;
            } else if (typeof p.contactId === "string") {
              const contact = await tx.contact.findFirst({ where: { id: p.contactId, organizationId: orgId }, select: { id: true } });
              contactId = contact?.id ?? null;
            }

            const sale = await tx.sale.create({
              data: {
                organizationId: orgId, invoiceNo, contactId,
                customerName: typeof p.customerName === "string" ? p.customerName.trim().slice(0, 100) || null : null,
                subtotal, discount, total, paid, due, status: "COMPLETED", idempotencyKey: key,
                createdById: session.userId, createdAt: when, items: { create: lines },
              },
            });

            if (paid > 0 && accountId) {
              await tx.transaction.create({
                data: {
                  organizationId: orgId, type: "INCOME", source: "SALE", amount: paid, accountId, saleId: sale.id,
                  description: `POS Sale ${invoiceNo}`, occurredAt: when, createdById: session.userId,
                },
              });
            }

            if (due > 0 && contactId) {
              const updatedContact = await tx.contact.update({ where: { id: contactId }, data: { currentDue: { increment: due } } });
              await tx.contactLedger.create({
                data: {
                  organizationId: orgId, contactId, refType: "SALE", refId: sale.id, description: `Credit Sale ${invoiceNo}`,
                  debit: due, credit: 0, balanceAfter: updatedContact.currentDue, createdById: session.userId,
                },
              });
            }
            return { invoiceNo, wentNegative };
          }, TX_OPTIONS);

          results.push({ idempotencyKey: key, status: "synced", refNo: out.invoiceNo });
        } else if (m.type === "CREATE_TX") {
          need(role, MONEY_ADMINS);
          const existing = await prisma.transaction.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
          if (existing) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: existing.id });
            continue;
          }
          const p = m.payload;
          if (p?.txType !== "INCOME" && p?.txType !== "EXPENSE") throw new Reject("Entry type is invalid");
          const amt = amount(p.amount, "Amount", false);

          const created = await prisma.$transaction(async (tx) => {
            const accountId = await validAccount(tx, orgId, p.accountId);
            let categoryId: string | null = null;
            if (p.categoryId) {
              const cat = await tx.txCategory.findFirst({ where: { id: p.categoryId, organizationId: orgId }, select: { id: true } });
              if (!cat) throw new Reject("Category is not valid");
              categoryId = cat.id;
            }
            const when = await postingTime(tx, orgId, m.createdAt);
            return tx.transaction.create({
              data: {
                organizationId: orgId, type: p.txType, source: "MANUAL", amount: amt, accountId, categoryId,
                description: (p.description || "Mobile entry").toString().slice(0, 200), occurredAt: when,
                idempotencyKey: key, createdById: session.userId,
              },
            });
          }, TX_OPTIONS);
          results.push({ idempotencyKey: key, status: "synced", refNo: created.id });
        } else if (m.type === "CREATE_ORDER") {
          const existing = await prisma.order.findUnique({ where: { idempotencyKey: key }, select: { orderNo: true } });
          if (existing) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: existing.orderNo });
            continue;
          }
          const p = m.payload;
          if (!Array.isArray(p?.items) || p.items.length === 0 || p.items.length > 100) throw new Reject("Order has no items");
          const customerName = text(p.customerName, "Customer name", 100);
          const customerPhone = text(p.customerPhone, "Customer phone", 30);
          const delivery = new Date(p.deliveryDate);
          if (Number.isNaN(delivery.getTime())) throw new Reject("Delivery date is invalid");

          const out = await prisma.$transaction(async (tx) => {
            const when = await postingTime(tx, orgId, m.createdAt);
            const seq = await tx.invoiceSequence.upsert({
              where: { organizationId: orgId },
              create: { organizationId: orgId, lastOrderNo: 1 },
              update: { lastOrderNo: { increment: 1 } },
            });
            const orderNo = `ORD-${String(seq.lastOrderNo).padStart(6, "0")}`;

            let subtotal = 0;
            const items: Array<{ productId: string; productName: string; quantity: number; unitPrice: number; lineTotal: number }> = [];
            for (const it of p.items) {
              const qty = quantity(it.quantity);
              const prod = await tx.product.findFirst({ where: { id: it.productId, organizationId: orgId, active: true } });
              if (!prod) throw new Reject("A product in this order no longer exists");
              const price = priceFor(role, prod as any, it.unitPrice);
              const lineTotal = Math.round(qty * price * 100) / 100;
              subtotal += lineTotal;
              items.push({ productId: prod.id, productName: prod.name, quantity: qty, unitPrice: price, lineTotal });
            }
            subtotal = Math.round(subtotal * 100) / 100;
            const discount = amount(p.discount, "Discount");
            if (discount > subtotal) throw new Reject("Discount is larger than the order");
            const total = Math.round((subtotal - discount) * 100) / 100;
            const advancePaid = Math.min(total, amount(p.advancePaid, "Advance"));
            const dueBalance = Math.round((total - advancePaid) * 100) / 100;
            let accountId: string | null = null;
            if (advancePaid > 0) accountId = await validAccount(tx, orgId, p.accountId);

            const order = await tx.order.create({
              data: {
                organizationId: orgId, orderNo, customerName, customerPhone, deliveryDate: delivery,
                subtotal, discount, advancePaid, total, dueBalance, status: "PENDING",
                notes: p.notes ? String(p.notes).slice(0, 500) : null, idempotencyKey: key,
                createdById: session.userId, items: { create: items },
              },
            });

            if (advancePaid > 0 && accountId) {
              await tx.transaction.create({
                data: {
                  organizationId: orgId, type: "INCOME", source: "MANUAL", amount: advancePaid, accountId,
                  description: `Order Advance ${orderNo}`, occurredAt: when, createdById: session.userId,
                },
              });
            }
            return { orderNo: order.orderNo };
          }, TX_OPTIONS);
          results.push({ idempotencyKey: key, status: "synced", refNo: out.orderNo });
        } else if (m.type === "UPDATE_ORDER_STATUS") {
          const p = m.payload;
          if (!ORDER_STATUSES.includes(p?.status)) throw new Reject("Order status is invalid");
          if (p.status === "CANCELLED") need(role, MANAGERS); // cancelling needs a manager
          const order = await prisma.order.findFirst({ where: { id: p.orderId, organizationId: orgId }, select: { status: true } });
          if (!order) throw new Reject("Order not found");
          if (order.status === "DELIVERED" || order.status === "CANCELLED") throw new Reject("This order is already closed");
          await prisma.order.updateMany({ where: { id: p.orderId, organizationId: orgId }, data: { status: p.status as any } });
          results.push({ idempotencyKey: key, status: "synced", refNo: p.orderId });
        } else if (m.type === "COLLECT_DUE") {
          const existing = await prisma.contactLedger.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
          if (existing) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: existing.id });
            continue;
          }
          const p = m.payload;
          const amt = amount(p?.amount, "Amount", false);

          await prisma.$transaction(async (tx) => {
            const accountId = await validAccount(tx, orgId, p.accountId);
            const current = await tx.contact.findFirst({ where: { id: p.contactId, organizationId: orgId }, select: { id: true, currentDue: true } });
            if (!current) throw new Reject("Customer not found");
            if (Number(current.currentDue) < amt) throw new Reject("Amount is more than the customer owes");
            const when = await postingTime(tx, orgId, m.createdAt);
            const contact = await tx.contact.update({ where: { id: current.id }, data: { currentDue: { decrement: amt } } });
            await tx.contactLedger.create({
              data: {
                organizationId: orgId, contactId: current.id, refType: "DUE_PAYMENT",
                description: (p.note || "Mobile due collection").toString().slice(0, 200),
                debit: 0, credit: amt, balanceAfter: contact.currentDue, idempotencyKey: key, createdById: session.userId,
              },
            });
            await tx.transaction.create({
              data: {
                organizationId: orgId, type: "INCOME", source: "CUSTOMER_DUE_PAYMENT", amount: amt, accountId,
                description: `Due collected from ${contact.name}`, occurredAt: when, createdById: session.userId,
              },
            });
          }, TX_OPTIONS);
          results.push({ idempotencyKey: key, status: "synced" });
        } else if (m.type === "OPEN_DAY") {
          need(role, MANAGERS);
          const existing = await prisma.daySession.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
          if (existing) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: existing.id });
            continue;
          }
          const openExisting = await prisma.daySession.findFirst({ where: { organizationId: orgId, status: "OPEN" }, select: { id: true } });
          if (openExisting) {
            results.push({ idempotencyKey: key, status: "already_synced", refNo: openExisting.id });
            continue;
          }
          const now = new Date();
          const daySession = await prisma.daySession.create({
            data: {
              organizationId: orgId, businessDate: getDhakaDateOnly(now), status: "OPEN", openedAt: now,
              openedById: session.userId, note: (m.payload?.note || "Opened from Mobile POS").toString().slice(0, 200),
              idempotencyKey: key,
            },
          });
          results.push({ idempotencyKey: key, status: "synced", refNo: daySession.id });
        } else {
          throw new Reject("Unknown mutation type");
        }
      } catch (itemErr: any) {
        if (itemErr?.code === "P2002") {
          // Two requests with the same key raced: the other one won.
          results.push({ idempotencyKey: key, status: "already_synced" });
        } else {
          results.push({
            idempotencyKey: key, status: "error", permanent: itemErr instanceof Reject,
            error: itemErr instanceof Reject ? itemErr.message : "Could not apply this entry. It will be retried.",
          });
          if (!(itemErr instanceof Reject)) console.error("Mobile push mutation failed:", key, itemErr);
        }
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    const status = err?.message?.startsWith("Unauthorized") ? 401 : 500;
    if (status === 500) console.error("Mobile push failed:", err);
    return NextResponse.json({ success: false, error: status === 401 ? err.message : "Sync push failed." }, { status });
  }
}
