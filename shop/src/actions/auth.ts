"use server";

import { prisma } from "@/lib/prisma";
import {
  clearSessionCookie,
  getSession,
  hashPassword,
  setSessionCookie,
  signToken,
  verifyPassword,
} from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import bcrypt from "bcryptjs";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12); // equalises timing for unknown emails
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
const fail = (error: string) => ({ success: false as const, error });

export async function loginAction(formData: { email?: string; password?: string }) {
  try {
    const email = formData.email?.trim().toLowerCase();
    const password = formData.password ?? "";
    if (!email || !password) return fail("Email and password are required.");

    const ip = clientIp(await headers());
    const limited = await rateLimit(`login-ip:${ip}`, 20, 15 * 60);
    if (!limited.ok) return fail("Too many attempts from this network. Try again in a few minutes.");

    const user = await prisma.user.findUnique({ where: { email } });
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      return fail("Too many failed attempts. Try again in 15 minutes.");
    }

    const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !ok || !user.active) {
      if (user) {
        const fails = user.failedLogins + 1;
        await prisma.user.update({
          where: { id: user.id },
          data: fails >= MAX_FAILS
            ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }
            : { failedLogins: fails },
        });
      }
      return fail("Invalid email or password."); // same message for every failure: no account probing
    }

    if (user.failedLogins || user.lockedUntil) {
      await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
    }

    const token = await signToken({
      userId: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId, tv: user.tokenVersion, authAt: Date.now(),
    });
    await setSessionCookie(token);
    return {
      success: true as const,
      user: { id: user.id, name: user.name, email: user.email, role: user.role, organizationId: user.organizationId },
    };
  } catch (err) {
    console.error("loginAction error:", err);
    return fail("Authentication failed. Please try again.");
  }
}

export async function logoutAction() {
  await clearSessionCookie();
  try {
    revalidatePath("/", "layout");
  } catch {}
  return { success: true as const };
}

export async function getCurrentSessionAction() {
  return await getSession();
}

/** Ends every session of the signed-in user on every device (web and mobile). */
export async function signOutEverywhereAction() {
  try {
    const session = await getSession();
    if (!session?.userId) return fail("You are not signed in.");
    await prisma.user.update({ where: { id: session.userId }, data: { tokenVersion: { increment: 1 } } });
    await clearSessionCookie();
    return { success: true as const };
  } catch (err) {
    console.error("signOutEverywhereAction error:", err);
    return fail("Could not sign out everywhere. Please try again.");
  }
}
