import Dexie, { type EntityTable } from "dexie";
import type { JobRecord } from "@/types/job";

const db = new Dexie("LinkedInJobCollector") as Dexie & {
  jobs: EntityTable<JobRecord, "id">;
};

db.version(1).stores({
  jobs: "id, externalId, syncStatus, lastSeenAt, updatedAt, deletedAt, company",
});

export { db };
