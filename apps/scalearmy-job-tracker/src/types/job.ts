/** Job metadata as published on the Scale Army Ashby job board. */
export interface BoardJob {
  id: string;
  title: string;
  department: string | null;
  team: string | null;
  compensation: string | null;
  location: string | null;
  secondaryLocations: string[];
  workplaceType: string | null;
  employmentType: string | null;
  /** ISO timestamp from Ashby. */
  postedAt: string | null;
  ashbyUrl: string | null;
  applyUrl: string | null;
}

export interface BoardCache {
  fetchedAt: number;
  jobs: Record<string, BoardJob>;
}

/** What the content script can read straight off a job card. */
export interface ListingJob {
  id: string;
  title: string;
  department: string | null;
  compensation: string | null;
  url: string;
}

export interface TrackedJob extends BoardJob {
  /** Link to the job on careers.scalearmy.com. */
  url: string;
  firstSeenAt: number;
  lastSeenAt: number;
  openedAt: number | null;
  appliedAt: number | null;
  /** Set when the job disappears from the board. */
  removedAt: number | null;
  updatedAt: number;
}

export type TrackedJobs = Record<string, TrackedJob>;

export interface Settings {
  /** Empty means every department is tracked. */
  trackedDepartments: string[];
  sortByPosted: boolean;
}
