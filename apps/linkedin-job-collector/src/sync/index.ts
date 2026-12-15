import { db } from "@/db";
import type { JobRecord } from "@/types/job";

/**
 * Implement this for whatever backend we end up pushing to. `push` receives
 * full records (including tombstones with `deletedAt` set) and must return the
 * ids the server durably accepted. Records are keyed by `id`, so the server
 * should upsert on it and can use `version`/`updatedAt` for conflict checks.
 */
export interface SyncAdapter {
  push(records: JobRecord[]): Promise<{ acceptedIds: string[] }>;
}

export interface PushResult {
  pushed: number;
  failed: number;
}

export async function countPending(): Promise<number> {
  return db.jobs.where("syncStatus").equals("pending").count();
}

export async function pushPendingChanges(
  adapter: SyncAdapter,
  { batchSize = 50 }: { batchSize?: number } = {},
): Promise<PushResult> {
  let pushed = 0;
  let failed = 0;
  let offset = 0;

  for (;;) {
    const batch = await db.jobs
      .where("syncStatus")
      .equals("pending")
      .offset(offset)
      .limit(batchSize)
      .toArray();
    if (batch.length === 0) break;

    const { acceptedIds } = await adapter.push(batch);
    const accepted = new Set(acceptedIds);
    const sentVersions = new Map(batch.map((r) => [r.id, r.version]));
    const now = Date.now();
    let settled = 0;

    await db.transaction("rw", db.jobs, async () => {
      for (const id of accepted) {
        const current = await db.jobs.get(id);
        // Edited locally while the push was in flight: leave it pending for the next run.
        if (!current || current.version !== sentVersions.get(id)) continue;
        if (current.deletedAt !== null) {
          await db.jobs.delete(id);
        } else {
          await db.jobs.update(id, { syncStatus: "synced", syncedAt: now });
        }
        settled++;
      }
    });

    pushed += accepted.size;
    failed += batch.length - accepted.size;
    // Whatever is still pending from this batch stays in the index; skip past it so the loop terminates.
    offset += batch.length - settled;
  }

  return { pushed, failed };
}
