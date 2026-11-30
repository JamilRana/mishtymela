import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMobileAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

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
      payload: {
        txType: "INCOME" | "EXPENSE";
        amount: number;
        accountId: string;
        categoryId?: string | null;
        description?: string;
      };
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
      payload: {
        orderId: string;
        status: "CONFIRMED" | "IN_PREPARATION" | "READY" | "DELIVERED" | "CANCELLED";
      };
    }
  | {
      idempotencyKey: string;
      type: "COLLECT_DUE";
      createdAt?: string;
      payload: {
        contactId: string;
        amount: number;
        accountId: string;
        note?: string;
      };
    }
  | {
      idempotencyKey: string;
      type: "OPEN_DAY";
      createdAt?: string;
      payload: { note?: string };
    };

export async function POST(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    const orgId = session.organizationId;
    const body = await req.json().catch(() => ({}));
    const mutations: MutationInput[] = Array.isArray(body.mutations) ? body.mutations : [];

    const results: Array<{ idempotencyKey: string; status: "synced" | "already_synced" | "error"; refNo?: string; error?: string }> = [];

    for (const m of mutations) {
      if (!m?.idempotencyKey || !m?.type) {
        results.push({ idempotencyKey: m?.idempotencyKey || "unknown", status: "error", error: "Invalid mutation envelope" });
        continue;
      }

      try {
        if (m.type === "CREATE_SALE") {
          const existing = await prisma.sale.findUnique({
            where: { idempotencyKey: m.idempotencyKey },
            select: { invoiceNo: true },
          });
          if (existing) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: existing.invoiceNo });
            continue;
          }

          const saleRes = await prisma.$transaction(async (tx) => {
            const seq = await tx.invoiceSequence.upsert({
              where: { organizationId: orgId },
              create: { organizationId: orgId, lastNo: 1 },
              update: { lastNo: { increment: 1 } },
            });
            const invoiceNo = `INV-${String(seq.lastNo).padStart(6, "0")}`;

            let subtotal = 0;
            const saleItemsData: Array<{
              productId: string;
              productName: string;
              quantity: number;
              unitPrice: number;
              unitCost: number;
              lineTotal: number;
            }> = [];

            for (const item of m.payload.items) {
              const prod = await tx.product.findFirstOrThrow({
                where: { id: item.productId, organizationId: orgId },
              });
              const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
              subtotal += lineTotal;
              saleItemsData.push({
                productId: prod.id,
                productName: prod.name,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                unitCost: Number(prod.avgCost),
                lineTotal,
              });

              const updatedProd = await tx.product.update({
                where: { id: prod.id },
                data: { stockQty: { decrement: item.quantity } },
              });

              await tx.stockMovement.create({
                data: {
                  organizationId: orgId,
                  productId: prod.id,
                  type: "SALE",
                  quantityDelta: -item.quantity,
                  unitCost: prod.avgCost,
                  balanceAfter: updatedProd.stockQty,
                  refType: "SALE",
                  note: `Mobile POS ${invoiceNo}`,
                  createdById: session.userId,
                },
              });
            }

            if (Array.isArray(m.payload.boxes)) {
              for (const box of m.payload.boxes) {
                if (box.quantity <= 0) continue;
                const boxProd = await tx.product.findFirst({
                  where: { id: box.productId, organizationId: orgId },
                });
                if (!boxProd) continue;
                const updatedBox = await tx.product.update({
                  where: { id: boxProd.id },
                  data: { stockQty: { decrement: box.quantity } },
                });
                await tx.stockMovement.create({
                  data: {
                    organizationId: orgId,
                    productId: boxProd.id,
                    type: "SALE",
                    quantityDelta: -box.quantity,
                    unitCost: boxProd.avgCost,
                    balanceAfter: updatedBox.stockQty,
                    refType: "SALE_BOX",
                    note: `Packaging ${invoiceNo}`,
                    createdById: session.userId,
                  },
                });
              }
            }

            const discount = Math.max(0, Number(m.payload.discount || 0));
            const total = Math.max(0, subtotal - discount);
            const paid = Math.min(total, Math.max(0, Number(m.payload.paid || 0)));
            const due = Math.max(0, total - paid);

            const sale = await tx.sale.create({
              data: {
                organizationId: orgId,
                invoiceNo,
                contactId: m.payload.contactId || null,
                customerName: m.payload.customerName || null,
                subtotal,
                discount,
                total,
                paid,
                due,
                status: "COMPLETED",
                idempotencyKey: m.idempotencyKey,
                createdById: session.userId,
                createdAt: m.createdAt ? new Date(m.createdAt) : new Date(),
                items: { create: saleItemsData },
              },
            });

            if (paid > 0 && m.payload.accountId) {
              await tx.transaction.create({
                data: {
                  organizationId: orgId,
                  type: "INCOME",
                  source: "SALE",
                  amount: paid,
                  accountId: m.payload.accountId,
                  saleId: sale.id,
                  description: `POS Sale ${invoiceNo}`,
                  occurredAt: m.createdAt ? new Date(m.createdAt) : new Date(),
                  createdById: session.userId,
                },
              });
            }

            if (due > 0 && m.payload.contactId) {
              const updatedContact = await tx.contact.update({
                where: { id: m.payload.contactId },
                data: { currentDue: { increment: due } },
              });
              await tx.contactLedger.create({
                data: {
                  organizationId: orgId,
                  contactId: m.payload.contactId,
                  refType: "SALE",
                  refId: sale.id,
                  description: `Credit Sale ${invoiceNo}`,
                  debit: due,
                  credit: 0,
                  balanceAfter: updatedContact.currentDue,
                  createdById: session.userId,
                },
              });
            }

            return { invoiceNo };
          });

          results.push({ idempotencyKey: m.idempotencyKey, status: "synced", refNo: saleRes.invoiceNo });
        } else if (m.type === "CREATE_TX") {
          const existing = await prisma.transaction.findUnique({
            where: { idempotencyKey: m.idempotencyKey },
            select: { id: true },
          });
          if (existing) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: existing.id });
            continue;
          }

          const created = await prisma.transaction.create({
            data: {
              organizationId: orgId,
              type: m.payload.txType,
              source: "MANUAL",
              amount: m.payload.amount,
              accountId: m.payload.accountId,
              categoryId: m.payload.categoryId || null,
              description: m.payload.description || "Mobile entry",
              occurredAt: m.createdAt ? new Date(m.createdAt) : new Date(),
              idempotencyKey: m.idempotencyKey,
              createdById: session.userId,
            },
          });

          results.push({ idempotencyKey: m.idempotencyKey, status: "synced", refNo: created.id });
        } else if (m.type === "CREATE_ORDER") {
          const existing = await prisma.order.findUnique({
            where: { idempotencyKey: m.idempotencyKey },
            select: { orderNo: true },
          });
          if (existing) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: existing.orderNo });
            continue;
          }

          const orderRes = await prisma.$transaction(async (tx) => {
            const seq = await tx.invoiceSequence.upsert({
              where: { organizationId: orgId },
              create: { organizationId: orgId, lastOrderNo: 1 },
              update: { lastOrderNo: { increment: 1 } },
            });
            const orderNo = `ORD-${String(seq.lastOrderNo).padStart(6, "0")}`;
            const subtotal = m.payload.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
            const discount = Math.max(0, Number(m.payload.discount || 0));
            const total = Math.max(0, subtotal - discount);
            const advancePaid = Math.min(total, Math.max(0, Number(m.payload.advancePaid || 0)));
            const dueBalance = Math.max(0, total - advancePaid);

            const order = await tx.order.create({
              data: {
                organizationId: orgId,
                orderNo,
                customerName: m.payload.customerName,
                customerPhone: m.payload.customerPhone,
                deliveryDate: new Date(m.payload.deliveryDate),
                subtotal,
                discount,
                advancePaid,
                total,
                dueBalance,
                status: "PENDING",
                notes: m.payload.notes || null,
                idempotencyKey: m.idempotencyKey,
                createdById: session.userId,
                items: {
                  create: m.payload.items.map((it) => ({
                    productId: it.productId,
                    productName: it.productName,
                    quantity: it.quantity,
                    unitPrice: it.unitPrice,
                    lineTotal: it.quantity * it.unitPrice,
                  })),
                },
              },
            });

            if (advancePaid > 0 && m.payload.accountId) {
              await tx.transaction.create({
                data: {
                  organizationId: orgId,
                  type: "INCOME",
                  source: "MANUAL",
                  amount: advancePaid,
                  accountId: m.payload.accountId,
                  description: `Order Advance ${orderNo}`,
                  occurredAt: m.createdAt ? new Date(m.createdAt) : new Date(),
                  createdById: session.userId,
                },
              });
            }

            return { orderNo: order.orderNo };
          });

          results.push({ idempotencyKey: m.idempotencyKey, status: "synced", refNo: orderRes.orderNo });
        } else if (m.type === "UPDATE_ORDER_STATUS") {
          await prisma.order.updateMany({
            where: { id: m.payload.orderId, organizationId: orgId },
            data: { status: m.payload.status },
          });
          results.push({ idempotencyKey: m.idempotencyKey, status: "synced", refNo: m.payload.orderId });
        } else if (m.type === "COLLECT_DUE") {
          const existing = await prisma.contactLedger.findUnique({
            where: { idempotencyKey: m.idempotencyKey },
            select: { id: true },
          });
          if (existing) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: existing.id });
            continue;
          }

          await prisma.$transaction(async (tx) => {
            const contact = await tx.contact.update({
              where: { id: m.payload.contactId },
              data: { currentDue: { decrement: m.payload.amount } },
            });
            await tx.contactLedger.create({
              data: {
                organizationId: orgId,
                contactId: m.payload.contactId,
                refType: "DUE_PAYMENT",
                description: m.payload.note || "Mobile due collection",
                debit: 0,
                credit: m.payload.amount,
                balanceAfter: contact.currentDue,
                idempotencyKey: m.idempotencyKey,
                createdById: session.userId,
              },
            });
            await tx.transaction.create({
              data: {
                organizationId: orgId,
                type: "INCOME",
                source: "CUSTOMER_DUE_PAYMENT",
                amount: m.payload.amount,
                accountId: m.payload.accountId,
                description: `Due collected from ${contact.name}`,
                occurredAt: m.createdAt ? new Date(m.createdAt) : new Date(),
                createdById: session.userId,
              },
            });
          });

          results.push({ idempotencyKey: m.idempotencyKey, status: "synced" });
        } else if (m.type === "OPEN_DAY") {
          const existing = await prisma.daySession.findUnique({
            where: { idempotencyKey: m.idempotencyKey },
            select: { id: true },
          });
          if (existing) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: existing.id });
            continue;
          }

          const openExisting = await prisma.daySession.findFirst({
            where: { organizationId: orgId, status: "OPEN" },
            select: { id: true },
          });
          if (openExisting) {
            results.push({ idempotencyKey: m.idempotencyKey, status: "already_synced", refNo: openExisting.id });
            continue;
          }

          const now = m.createdAt ? new Date(m.createdAt) : new Date();
          const daySession = await prisma.daySession.create({
            data: {
              organizationId: orgId,
              businessDate: now,
              status: "OPEN",
              openedAt: now,
              openedById: session.userId,
              note: m.payload.note || "Opened from Mobile POS",
              idempotencyKey: m.idempotencyKey,
            },
          });
          results.push({ idempotencyKey: m.idempotencyKey, status: "synced", refNo: daySession.id });
        }
      } catch (itemErr: any) {
        results.push({
          idempotencyKey: m.idempotencyKey,
          status: "error",
          error: itemErr?.message || "Failed to apply mutation",
        });
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    const status = err?.message?.startsWith("Unauthorized") ? 401 : 500;
    return NextResponse.json({ success: false, error: err?.message || "Sync push failed." }, { status });
  }
}
