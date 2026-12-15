import { db } from "@/db";
import type { ExtractedJob, JobRecord } from "@/types/job";

export function jobRecordId(externalId: string): string {
  return `linkedin:${externalId}`;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function contentHashOf(job: ExtractedJob): Promise<string> {
  return sha256Hex(
    JSON.stringify([
      job.title,
      job.company,
      job.location,
      job.workplaceType,
      job.employmentType,
      job.seniorityLevel,
      job.salary,
      job.descriptionText,
    ]),
  );
}

function prefer<T>(next: T | null | undefined, prev: T | null | undefined): T | null {
  if (next === null || next === undefined || next === "") return prev ?? null;
  return next;
}

/** Scrapes are partial when LinkedIn hasn't rendered everything yet, so never let an empty value overwrite a stored one. */
function mergeExtracted(prev: ExtractedJob, next: ExtractedJob): ExtractedJob {
  return {
    externalId: next.externalId,
    url: next.url,
    pageUrl: next.pageUrl,
    title: next.title || prev.title,
    company: prefer(next.company, prev.company),
    companyUrl: prefer(next.companyUrl, prev.companyUrl),
    companyLogoUrl: prefer(next.companyLogoUrl, prev.companyLogoUrl),
    location: prefer(next.location, prev.location),
    workplaceType: prefer(next.workplaceType, prev.workplaceType),
    employmentType: prefer(next.employmentType, prev.employmentType),
    seniorityLevel: prefer(next.seniorityLevel, prev.seniorityLevel),
    salary: prefer(next.salary, prev.salary),
    postedText: prefer(next.postedText, prev.postedText),
    postedAt: prefer(next.postedAt, prev.postedAt),
    applicantsText: prefer(next.applicantsText, prev.applicantsText),
    insights: next.insights.length > 0 ? next.insights : prev.insights,
    descriptionText: next.descriptionText || prev.descriptionText,
    descriptionHtml: next.descriptionHtml || prev.descriptionHtml,
  };
}

export async function upsertJob(
  extracted: ExtractedJob,
  { isRefresh }: { isRefresh: boolean },
): Promise<"created" | "updated" | "unchanged"> {
  const id = jobRecordId(extracted.externalId);
  const now = Date.now();

  return db.transaction("rw", db.jobs, async () => {
    const existing = await db.jobs.get(id);

    if (!existing) {
      await db.jobs.add({
        ...extracted,
        id,
        source: "linkedin",
        contentHash: await contentHashOf(extracted),
        firstSeenAt: now,
        lastSeenAt: now,
        viewCount: 1,
        updatedAt: now,
        version: 1,
        syncStatus: "pending",
        syncedAt: null,
        deletedAt: null,
      });
      return "created";
    }

    const merged = mergeExtracted(existing, extracted);
    const contentHash = await contentHashOf(merged);
    const contentChanged = contentHash !== existing.contentHash;

    if (isRefresh && !contentChanged) return "unchanged";

    await db.jobs.put({
      ...existing,
      ...merged,
      contentHash,
      lastSeenAt: now,
      viewCount: isRefresh ? existing.viewCount : existing.viewCount + 1,
      updatedAt: now,
      version: existing.version + 1,
      syncStatus: "pending",
      // Opening a job again means it's relevant again.
      deletedAt: null,
    });
    return "updated";
  });
}

export async function softDeleteJob(id: string): Promise<void> {
  await db.transaction("rw", db.jobs, async () => {
    const existing = await db.jobs.get(id);
    if (!existing) return;
    const now = Date.now();
    await db.jobs.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
      version: existing.version + 1,
      syncStatus: "pending",
    });
  });
}

export async function listActiveJobs(): Promise<JobRecord[]> {
  const jobs = await db.jobs.orderBy("lastSeenAt").reverse().toArray();
  return jobs.filter((j) => j.deletedAt === null);
}
