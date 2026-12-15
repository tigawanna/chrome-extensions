import { getStored, onStoredChange, setStored } from "@repo/libs/chrome-storage";
import type { BoardCache, Settings, TrackedJobs } from "@/types/job";

export const JOBS_KEY = "jobs";
export const BOARD_KEY = "board";
export const SETTINGS_KEY = "settings";

export const DEFAULT_SETTINGS: Settings = {
  trackedDepartments: [],
  sortByPosted: true,
};

export function getJobs(): Promise<TrackedJobs> {
  return getStored<TrackedJobs>(JOBS_KEY, {});
}

export function setJobs(jobs: TrackedJobs): Promise<void> {
  return setStored(JOBS_KEY, jobs);
}

export function getBoardCache(): Promise<BoardCache | null> {
  return getStored<BoardCache | null>(BOARD_KEY, null);
}

export function setBoardCache(board: BoardCache): Promise<void> {
  return setStored(BOARD_KEY, board);
}

export function withDefaultSettings(value: Partial<Settings> | undefined): Settings {
  return { ...DEFAULT_SETTINGS, ...value };
}

export async function getSettings(): Promise<Settings> {
  return withDefaultSettings(await getStored<Partial<Settings>>(SETTINGS_KEY, {}));
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  await setStored(SETTINGS_KEY, { ...(await getSettings()), ...patch });
}

export function onStorageKeyChange<T>(
  key: string,
  listener: (value: T | undefined) => void,
): () => void {
  return onStoredChange(key, listener);
}
