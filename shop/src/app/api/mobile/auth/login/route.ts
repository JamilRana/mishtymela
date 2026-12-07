import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signMobileToken, verifyPassword } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12);
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json({ success: false, error: "Email and password are required." }, { status: 400 });
    }

    const limited = await rateLimit(`login-ip:${clientIp(req.headers)}`, 20, 15 * 60);
    if (!limited.ok) {
      return NextResponse.json(
        { success: false, error: "Too many attempts from this network. Try again in a few minutes." },
        { status: 429, headers: { "Retry-After": String(limited.retryAfterSec) } }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { organization: true },
    });

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      return NextResponse.json(
        { success: false, error: "Too many failed attempts. Try again in 15 minutes." },
        { status: 429 }
      );
    }

    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !ok || !user.active) {
      if (user) {
        const fails = user.failedLogins + 1;
        await prisma.user.update({
          where: { id: user.id },
          data:
            fails >= MAX_FAILS
              ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
              : { failedLogins: fails },
        });
      }
      return NextResponse.json({ success: false, error: "Invalid email or password." }, { status: 401 });
    }

    if (user.failedLogins || user.lockedUntil) {
      await prisma.user.update({
        where: { id: user.id },
        data: { failedLogins: 0, lockedUntil: null },
      });
    }

    const { token, expiresAt } = await signMobileToken({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
      tv: user.tokenVersion,
      authAt: Date.now(),
    });

    return NextResponse.json({
      success: true,
      token,
      expiresAt,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
      organization: {
        id: user.organization.id,
        name: user.organization.name,
        address: user.organization.address,
        phone: user.organization.phone,
        receiptFooter: user.organization.receiptFooter,
      },
    });
  } catch (err) {
    console.error("mobile login error:", err);
    return NextResponse.json({ success: false, error: "Authentication failed." }, { status: 500 });
  }
}
