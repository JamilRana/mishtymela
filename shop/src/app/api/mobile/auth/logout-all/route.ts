import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireMobileAuth } from "@/lib/auth";

/** Ends every session of this user on every device, including this one. */
export async function POST(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    await prisma.user.update({ where: { id: session.userId }, data: { tokenVersion: { increment: 1 } } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Unauthorized" }, { status: 401 });
  }
}
