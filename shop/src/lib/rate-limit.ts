import { prisma } from "@/lib/prisma";

/**
 * Fixed-window counter stored in the database, so it works across serverless instances.
 * Returns ok=false once more than `limit` hits happen inside `windowSec` seconds for the same key.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfterSec: number }> {
  const now = new Date();
  const cutoff = new Date(now.getTime() - windowSec * 1000);
  const rows = await prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "RateLimit" ("key", "count", "windowStart") VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."windowStart" < ${cutoff} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "windowStart" = CASE WHEN "RateLimit"."windowStart" < ${cutoff} THEN ${now} ELSE "RateLimit"."windowStart" END
    RETURNING "count", "windowStart"`;
  const row = rows[0];
  const retryAfterSec = Math.max(1, Math.ceil((new Date(row.windowStart).getTime() + windowSec * 1000 - now.getTime()) / 1000));

  if (Math.random() < 0.02) {
    // Housekeeping: forget counters older than a day.
    void prisma.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 86_400_000) } } }).catch(() => {});
  }
  return { ok: Number(row.count) <= limit, retryAfterSec };
}

export function clientIp(h: Headers): string {
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}
