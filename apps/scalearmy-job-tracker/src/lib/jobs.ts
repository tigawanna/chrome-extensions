import { toMs } from "@/lib/format";
import type { BoardJob, ListingJob, TrackedJob } from "@/types/job";

export const ASHBY_BOARD_URL =
  "https://api.ashbyhq.com/posting-api/job-board/Scale%20Army%20Careers?includeCompensation=true";

export function careersUrl(id: string): string {
  return `https://careers.scalearmy.com/careers/?ashby_jid=${id}`;
}

interface AshbyJob {
  id: string;
  title: string;
  department?: string | null;
  team?: string | null;
  employmentType?: string | null;
  location?: string | null;
  secondaryLocations?: { location?: string | null }[];
  workplaceType?: string | null;
  publishedAt?: string | null;
  isListed?: boolean;
  jobUrl?: string | null;
  applyUrl?: string | null;
  shouldDisplayCompensationOnJobPostings?: boolean;
  compensation?: {
    compensationTierSummary?: string | null;
    scrapeableCompensationSalarySummary?: string | null;
  } | null;
}

function fromAshby(job: AshbyJob): BoardJob {
  const compensation =
    job.shouldDisplayCompensationOnJobPostings === false
      ? null
      : (job.compensation?.compensationTierSummary ??
        job.compensation?.scrapeableCompensationSalarySummary ??
        null);
  return {
    id: job.id,
    title: job.title.trim(),
    department: job.department ?? null,
    team: job.team ?? null,
    compensation,
    location: job.location ?? null,
    secondaryLocations: (job.secondaryLocations ?? [])
      .map((l) => l.location)
      .filter((l): l is string => !!l),
    workplaceType: job.workplaceType ?? null,
    employmentType: job.employmentType ?? null,
    postedAt: job.publishedAt ?? null,
    ashbyUrl: job.jobUrl ?? null,
    applyUrl: job.applyUrl ?? null,
  };
}

export async function fetchBoard(): Promise<Record<string, BoardJob>> {
  const response = await fetch(ASHBY_BOARD_URL);
  if (!response.ok) throw new Error(`Ashby board returned ${response.status}`);
  const body = (await response.json()) as { jobs?: AshbyJob[] };
  if (!Array.isArray(body.jobs)) throw new Error("Ashby board response has no jobs array");
  const jobs: Record<string, BoardJob> = {};
  for (const job of body.jobs) {
    if (job.isListed === false || !job.id) continue;
    jobs[job.id] = fromAshby(job);
  }
  return jobs;
}

function emptyRecord(id: string, now: number): TrackedJob {
  return {
    id,
    title: "Untitled",
    department: null,
    team: null,
    compensation: null,
    location: null,
    secondaryLocations: [],
    workplaceType: null,
    employmentType: null,
    postedAt: null,
    ashbyUrl: null,
    applyUrl: null,
    url: careersUrl(id),
    firstSeenAt: now,
    lastSeenAt: now,
    openedAt: null,
    appliedAt: null,
    removedAt: null,
    updatedAt: now,
  };
}

/** Board data is authoritative; card data fills in when the Ashby feed is unavailable. */
export function upsertSeen(
  existing: TrackedJob | undefined,
  id: string,
  listing: ListingJob | null,
  board: BoardJob | undefined,
  now: number,
): TrackedJob {
  const base = existing ?? emptyRecord(id, now);
  return {
    ...base,
    ...(listing && {
      title: listing.title || base.title,
      department: listing.department ?? base.department,
      compensation: listing.compensation ?? base.compensation,
      url: listing.url || base.url,
    }),
    ...board,
    lastSeenAt: now,
    removedAt: board ? null : base.removedAt,
    updatedAt: now,
  };
}

function minTime(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
}

function maxTime(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

/** Merging keeps the earliest first-seen/opened/applied and the latest last-seen, so importing is idempotent. */
export function mergeImported(existing: TrackedJob | undefined, incoming: TrackedJob): TrackedJob {
  if (!existing) return incoming;
  const newer = incoming.updatedAt > existing.updatedAt ? incoming : existing;
  return {
    ...newer,
    firstSeenAt: Math.min(existing.firstSeenAt, incoming.firstSeenAt),
    lastSeenAt: Math.max(existing.lastSeenAt, incoming.lastSeenAt),
    openedAt: minTime(existing.openedAt, incoming.openedAt),
    appliedAt: minTime(existing.appliedAt, incoming.appliedAt),
    removedAt: newer.removedAt,
    updatedAt: maxTime(existing.updatedAt, incoming.updatedAt) ?? Date.now(),
  };
}

const TIME_FIELDS = [
  "firstSeenAt",
  "lastSeenAt",
  "openedAt",
  "appliedAt",
  "removedAt",
  "updatedAt",
] as const;

export interface ExportPayload {
  app: "scalearmy-job-tracker";
  version: 1;
  exportedAt: string;
  jobs: Record<string, unknown>[];
}

export function toExportPayload(jobs: TrackedJob[]): ExportPayload {
  return {
    app: "scalearmy-job-tracker",
    version: 1,
    exportedAt: new Date().toISOString(),
    jobs: jobs.map((job) => {
      const out: Record<string, unknown> = { ...job };
      for (const field of TIME_FIELDS) {
        const ms = job[field];
        out[field] = ms === null ? null : new Date(ms).toISOString();
      }
      return out;
    }),
  };
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

/** Accepts our export payload or a bare array of jobs; timestamps may be ISO strings or epoch ms. */
export function parseImport(text: string): TrackedJob[] {
  const data: unknown = JSON.parse(text);
  const list = Array.isArray(data) ? data : (data as { jobs?: unknown })?.jobs;
  if (!Array.isArray(list)) throw new Error("Expected a JSON array of jobs or an export file");

  const now = Date.now();
  const jobs: TrackedJob[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id);
    if (!id) continue;
    const firstSeenAt = toMs(r.firstSeenAt as string | number) ?? now;
    jobs.push({
      id,
      title: str(r.title) ?? "Untitled",
      department: str(r.department),
      team: str(r.team),
      compensation: str(r.compensation),
      location: str(r.location),
      secondaryLocations: Array.isArray(r.secondaryLocations)
        ? r.secondaryLocations.filter((l): l is string => typeof l === "string")
        : [],
      workplaceType: str(r.workplaceType),
      employmentType: str(r.employmentType),
      postedAt: str(r.postedAt),
      ashbyUrl: str(r.ashbyUrl),
      applyUrl: str(r.applyUrl),
      url: str(r.url) ?? careersUrl(id),
      firstSeenAt,
      lastSeenAt: toMs(r.lastSeenAt as string | number) ?? firstSeenAt,
      openedAt: toMs(r.openedAt as string | number),
      appliedAt: toMs(r.appliedAt as string | number),
      removedAt: toMs(r.removedAt as string | number),
      updatedAt: toMs(r.updatedAt as string | number) ?? firstSeenAt,
    });
  }
  return jobs;
}

const CSV_COLUMNS: [string, (job: TrackedJob) => string | number | null][] = [
  ["title", (j) => j.title],
  ["department", (j) => j.department],
  ["team", (j) => j.team],
  ["compensation", (j) => j.compensation],
  ["location", (j) => [j.location, ...j.secondaryLocations].filter(Boolean).join("; ")],
  ["workplace", (j) => j.workplaceType],
  ["employment_type", (j) => j.employmentType],
  ["posted_at", (j) => j.postedAt],
  ["first_seen_at", (j) => new Date(j.firstSeenAt).toISOString()],
  ["last_seen_at", (j) => new Date(j.lastSeenAt).toISOString()],
  ["opened_at", (j) => (j.openedAt ? new Date(j.openedAt).toISOString() : null)],
  ["applied_at", (j) => (j.appliedAt ? new Date(j.appliedAt).toISOString() : null)],
  ["removed_at", (j) => (j.removedAt ? new Date(j.removedAt).toISOString() : null)],
  ["url", (j) => j.url],
  ["ashby_url", (j) => j.ashbyUrl],
  ["apply_url", (j) => j.applyUrl],
  ["id", (j) => j.id],
];

function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(jobs: TrackedJob[]): string {
  const header = CSV_COLUMNS.map(([name]) => name).join(",");
  const rows = jobs.map((job) => CSV_COLUMNS.map(([, get]) => csvCell(get(job))).join(","));
  return [header, ...rows].join("\r\n");
}

export function sortByPostedDesc(
  a: { postedAt: string | null },
  b: { postedAt: string | null },
): number {
  return (toMs(b.postedAt) ?? 0) - (toMs(a.postedAt) ?? 0);
}
