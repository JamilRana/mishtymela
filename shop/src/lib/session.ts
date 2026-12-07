import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { Role } from "@prisma/client";

export const SESSION_COOKIE_NAME = "sweet_shop_session";

const rawSecret = process.env.AUTH_SECRET;
const hasSecret = Boolean(rawSecret && rawSecret.length >= 32);
if (!hasSecret && process.env.NODE_ENV === "production") {
  // Fail closed: never sign sessions with a secret that lives in the source code.
  throw new Error("AUTH_SECRET must be set to a random string of 32+ characters.");
}
const secretKey = hasSecret ? (rawSecret as string) : "dev-only-secret-never-use-in-production-0000";

const JWT_SECRET = new TextEncoder().encode(secretKey);

export interface SessionPayload {
  userId: string;
  name: string;
  email: string;
  role: Role;
  organizationId: string;
  /** Matches User.tokenVersion; bumping that number ends every session of the user. */
  tv?: number;
  /** When the password was last entered (ms). Mobile refreshes cannot extend a session past 30 days from this. */
  authAt?: number;
}

/**
 * Sign a session payload into a JWT.
 */
export async function signToken(payload: SessionPayload, expiresIn: string = "12h"): Promise<string> {
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(JWT_SECRET);
}

export async function signMobileToken(payload: SessionPayload): Promise<{ token: string; expiresAt: string }> {
  const token = await signToken(payload, "7d");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  return { token, expiresAt };
}

/**
 * Verify a JWT string and return the session payload.
 * Fully Edge and Node runtime compatible.
 */
export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    return {
      userId: payload.userId as string,
      name: payload.name as string,
      email: payload.email as string,
      role: payload.role as Role,
      organizationId: payload.organizationId as string,
      tv: typeof payload.tv === "number" ? payload.tv : 0,
      authAt: typeof payload.authAt === "number" ? payload.authAt : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Read the session from the incoming cookies in Server Components / Actions.
 */
export async function getSession(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;
    return await verifyToken(token);
  } catch {
    return null;
  }
}

/**
 * Enforce authentication. Throws if unauthenticated.
 */
export async function requireAuth(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session || !session.userId || !session.organizationId) {
    throw new Error("Unauthorized: Active session required.");
  }
  return session;
}

/**
 * Enforce role-based access control. Throws if role is insufficient.
 */
export async function requireRole(allowedRoles: Role[]): Promise<SessionPayload> {
  const session = await requireAuth();
  if (!allowedRoles.includes(session.role)) {
    throw new Error(`Forbidden: Role '${session.role}' is not authorized for this operation.`);
  }
  return session;
}

/**
 * Set the HTTP-only session cookie.
 */
export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12, // 12 hours
    secure: process.env.NODE_ENV === "production",
  });
}

/**
 * Clear the session cookie.
 */
export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
}
