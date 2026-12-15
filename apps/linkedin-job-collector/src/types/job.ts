/** Fields scraped from a LinkedIn job page. */
export interface ExtractedJob {
  externalId: string;
  url: string;
  pageUrl: string;
  title: string;
  company: string | null;
  companyUrl: string | null;
  companyLogoUrl: string | null;
  location: string | null;
  workplaceType: string | null;
  employmentType: string | null;
  seniorityLevel: string | null;
  salary: string | null;
  postedText: string | null;
  /** ISO date, only available when the page exposes structured data. */
  postedAt: string | null;
  applicantsText: string | null;
  insights: string[];
  descriptionText: string;
  descriptionHtml: string;
}

export type SyncStatus = "pending" | "synced";

export interface JobRecord extends ExtractedJob {
  /** `${source}:${externalId}` - stable across devices so the server can upsert on it. */
  id: string;
  source: "linkedin";
  contentHash: string;
  firstSeenAt: number;
  lastSeenAt: number;
  viewCount: number;
  updatedAt: number;
  /** Incremented on every local write; used to detect writes that race a sync push. */
  version: number;
  syncStatus: SyncStatus;
  syncedAt: number | null;
  /** Tombstone: deletions are kept until they have been pushed. */
  deletedAt: number | null;
}

export interface SaveJobMessage {
  type: "SAVE_JOB";
  job: ExtractedJob;
  /** Re-capture of a job already saved during the same view (late-loading fields). */
  isRefresh: boolean;
}

export interface SaveJobResponse {
  ok: boolean;
  status?: "created" | "updated" | "unchanged";
  error?: string;
}
