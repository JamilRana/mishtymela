import { NextResponse } from "next/server";
import { requireMobileAuth, signMobileToken } from "@/lib/auth";

const MAX_SESSION_AGE_MS = 30 * 24 * 60 * 60 * 1000; // a phone must enter the password again at least every 30 days

export async function POST(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    const authAt = session.authAt ?? Date.now();
    if (Date.now() - authAt > MAX_SESSION_AGE_MS) {
      throw new Error("Unauthorized: Please sign in again.");
    }
    const { token, expiresAt } = await signMobileToken({ ...session, authAt });
    return NextResponse.json({
      success: true,
      token,
      expiresAt,
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
        organizationId: session.organizationId,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Unauthorized" },
      { status: 401 }
    );
  }
}
