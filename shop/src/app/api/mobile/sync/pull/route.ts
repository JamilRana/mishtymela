import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMobileAuth } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    const orgId = session.organizationId;

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      products,
      categories,
      accounts,
      txCategories,
      contacts,
      orders,
      activeDaySession,
      todaySalesAgg,
      todayExpensesAgg,
    ] = await Promise.all([
      prisma.product.findMany({
        where: { organizationId: orgId, active: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          categoryId: true,
          name: true,
          sku: true,
          barcode: true,
          unit: true,
          productType: true,
          isSellable: true,
          sellingPrice: true,
          avgCost: true,
          stockQty: true,
          reorderLevel: true,
          updatedAt: true,
        },
      }),
      prisma.category.findMany({
        where: { organizationId: orgId },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      prisma.account.findMany({
        where: { organizationId: orgId, active: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true, type: true },
      }),
      prisma.txCategory.findMany({
        where: { organizationId: orgId },
        orderBy: { name: "asc" },
        select: { id: true, name: true, type: true },
      }),
      prisma.contact.findMany({
        where: { organizationId: orgId, active: true, type: "CUSTOMER" },
        orderBy: { name: "asc" },
        select: { id: true, name: true, phone: true, currentDue: true, creditLimit: true },
      }),
      prisma.order.findMany({
        where: {
          organizationId: orgId,
          status: { in: ["PENDING", "CONFIRMED", "IN_PREPARATION", "READY"] },
        },
        orderBy: { deliveryDate: "asc" },
        take: 100,
        include: {
          items: {
            select: {
              id: true,
              productId: true,
              productName: true,
              quantity: true,
              unitPrice: true,
              lineTotal: true,
            },
          },
        },
      }),
      prisma.daySession.findFirst({
        where: { organizationId: orgId, status: "OPEN" },
        orderBy: { openedAt: "desc" },
        select: { id: true, businessDate: true, status: true, openedAt: true },
      }),
      prisma.sale.aggregate({
        where: {
          organizationId: orgId,
          status: "COMPLETED",
          createdAt: { gte: startOfToday },
        },
        _sum: { total: true, paid: true, due: true },
        _count: { id: true },
      }),
      prisma.transaction.aggregate({
        where: {
          organizationId: orgId,
          type: "EXPENSE",
          voidedAt: null,
          occurredAt: { gte: startOfToday },
        },
        _sum: { amount: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      serverTime: new Date().toISOString(),
      products: products.map((p) => ({
        ...p,
        sellingPrice: Number(p.sellingPrice),
        avgCost: Number(p.avgCost),
        stockQty: Number(p.stockQty),
        reorderLevel: Number(p.reorderLevel),
      })),
      categories,
      accounts,
      txCategories,
      contacts: contacts.map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        balance: Number(c.currentDue),
        creditLimit: c.creditLimit ? Number(c.creditLimit) : null,
      })),
      orders: orders.map((o) => ({
        id: o.id,
        orderNo: o.orderNo,
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        deliveryDate: o.deliveryDate.toISOString(),
        total: Number(o.total),
        advancePaid: Number(o.advancePaid),
        dueBalance: Number(o.dueBalance),
        status: o.status,
        notes: o.notes,
        items: o.items.map((it) => ({
          ...it,
          quantity: Number(it.quantity),
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
        })),
      })),
      daySession: activeDaySession
        ? {
            id: activeDaySession.id,
            businessDate: activeDaySession.businessDate.toISOString(),
            status: activeDaySession.status,
            openedAt: activeDaySession.openedAt.toISOString(),
          }
        : null,
      todaySummary: {
        revenue: Number(todaySalesAgg._sum.total ?? 0),
        collected: Number(todaySalesAgg._sum.paid ?? 0),
        due: Number(todaySalesAgg._sum.due ?? 0),
        ordersCount: todaySalesAgg._count.id,
        expenses: Number(todayExpensesAgg._sum.amount ?? 0),
      },
    });
  } catch (err: any) {
    const status = err?.message?.startsWith("Unauthorized") ? 401 : 500;
    return NextResponse.json({ success: false, error: err?.message || "Sync pull failed." }, { status });
  }
}
