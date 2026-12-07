/** Pure helpers for delta sync. No React Native imports, so they are tested in Node (scripts/test-sync.mjs). */

export const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name);

/** Removes the server's `active` flag before storing an item on the phone. */
export function stripActive<T extends { id: string }>(items: Array<T & { active?: boolean }>): T[] {
  return items.map((item) => {
    const { active: _active, ...rest } = item as T & { active?: boolean };
    return rest as unknown as T;
  });
}

/** Applies changed items to the current list: new and edited items replace, deactivated items disappear. */
export function mergeById<T extends { id: string }>(
  current: T[],
  changed: Array<T & { active?: boolean }>,
  sortBy?: (a: T, b: T) => number
): T[] {
  const map = new Map<string, T>(current.map((item) => [item.id, item]));
  for (const item of changed) {
    if (item.active === false) map.delete(item.id);
    else map.set(item.id, stripActive([item])[0]);
  }
  const out = [...map.values()];
  return sortBy ? out.sort(sortBy) : out;
}

const FULL_PULL_EVERY_MS = 24 * 60 * 60 * 1000;
const CURSOR_MARGIN_MS = 60 * 1000;

/** The `since` value for a delta pull, or null when a full pull is needed (no cursor, or the last full pull is over a day old). */
export function pullCursorParam(
  snap: { pullCursor?: string | null; lastFullPullAt?: string | null },
  nowMs: number = Date.now()
): string | null {
  if (!snap.pullCursor || !snap.lastFullPullAt) return null;
  const full = Date.parse(snap.lastFullPullAt);
  const cursor = Date.parse(snap.pullCursor);
  if (Number.isNaN(full) || Number.isNaN(cursor) || nowMs - full > FULL_PULL_EVERY_MS) return null;
  return new Date(cursor - CURSOR_MARGIN_MS).toISOString(); // a small overlap so nothing is missed between two clocks
}
