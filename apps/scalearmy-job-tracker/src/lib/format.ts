const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const FRESH_POST_DAYS = 7;
export const OLD_POST_DAYS = 30;

export function toMs(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const ms = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** "just now", "5m ago", "3h ago", "4d ago", "2mo ago". */
export function compactAge(value: string | number, now = Date.now()): string {
  const ms = toMs(value);
  if (ms === null) return "";
  const diff = Math.max(0, now - ms);
  if (diff < MINUTE) return "just now";
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)}m ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h ago`;
  if (diff < 60 * DAY) return `${Math.floor(diff / DAY)}d ago`;
  return `${Math.floor(diff / (30 * DAY))}mo ago`;
}

export type PostedTone = "fresh" | "recent" | "old";

export function postedTone(postedAt: string | number, now = Date.now()): PostedTone {
  const ms = toMs(postedAt) ?? now;
  const days = (now - ms) / DAY;
  if (days <= FRESH_POST_DAYS) return "fresh";
  if (days <= OLD_POST_DAYS) return "recent";
  return "old";
}

export function formatDateTime(value: string | number | null | undefined): string {
  const ms = toMs(value);
  if (ms === null) return "";
  return new Date(ms).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function isWithin(value: number | null, windowMs: number, now = Date.now()): boolean {
  return value !== null && now - value <= windowMs;
}

export const ONE_DAY_MS = DAY;
