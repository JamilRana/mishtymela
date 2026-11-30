import { NextResponse } from "next/server";
import { requireMobileAuth, signMobileToken } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const session = await requireMobileAuth(req);
    const { token, expiresAt } = await signMobileToken(session);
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
