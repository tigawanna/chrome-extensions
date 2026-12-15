import type { BoardJob, ListingJob, TrackedJob, TrackedJobs } from "@/types/job";

export type Message =
  | { type: "GET_BOARD" }
  | { type: "MARK_SEEN"; jobs: ListingJob[]; newOnPage: number }
  | { type: "MARK_OPENED"; id: string; listing: ListingJob | null }
  | { type: "SET_APPLIED"; id: string; applied: boolean; listing: ListingJob | null }
  | { type: "DELETE_JOB"; id: string }
  | { type: "IMPORT_JOBS"; jobs: TrackedJob[] };

export interface ResponseMap {
  GET_BOARD: { board: Record<string, BoardJob> | null; jobs: TrackedJobs };
  MARK_SEEN: { jobs: TrackedJobs };
  MARK_OPENED: { job: TrackedJob | null };
  SET_APPLIED: { job: TrackedJob | null };
  DELETE_JOB: Record<string, never>;
  IMPORT_JOBS: { added: number; merged: number };
}

export type Response<T extends Message["type"]> =
  | ({ ok: true } & ResponseMap[T])
  | { ok: false; error: string };

export async function send<M extends Message>(message: M): Promise<ResponseMap[M["type"]]> {
  const response: Response<M["type"]> | undefined = await chrome.runtime.sendMessage(message);
  if (!response) throw new Error(`No response to ${message.type}`);
  if (!response.ok) throw new Error(response.error);
  return response;
}
