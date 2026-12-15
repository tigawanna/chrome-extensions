import { fetchBoard, mergeImported, upsertSeen } from "@/lib/jobs";
import type { Message, Response, ResponseMap } from "@/lib/messages";
import { getBoardCache, getJobs, setBoardCache, setJobs } from "@/lib/storage";
import type { BoardCache, TrackedJobs } from "@/types/job";

const BOARD_MAX_AGE_MS = 5 * 60_000;

/** Every write is read-modify-write on one storage key, so they must not interleave. */
let writeQueue: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.catch(() => {});
  return run;
}

function updateJobs<T>(fn: (jobs: TrackedJobs, now: number) => T): Promise<T> {
  return serialized(async () => {
    const jobs = await getJobs();
    const result = fn(jobs, Date.now());
    await setJobs(jobs);
    return result;
  });
}

/** Keeps tracked jobs' metadata current and flags the ones that left the board. */
function reconcile(board: BoardCache): Promise<void> {
  return updateJobs((jobs, now) => {
    for (const [id, job] of Object.entries(jobs)) {
      const listed = board.jobs[id];
      if (listed) {
        jobs[id] = { ...job, ...listed, removedAt: null };
      } else if (job.removedAt === null) {
        jobs[id] = { ...job, removedAt: now, updatedAt: now };
      }
    }
  });
}

let boardInFlight: Promise<BoardCache | null> | null = null;

async function getBoard(): Promise<BoardCache | null> {
  const cached = await getBoardCache();
  if (cached && Date.now() - cached.fetchedAt < BOARD_MAX_AGE_MS) return cached;

  boardInFlight ??= (async () => {
    try {
      const jobs = await fetchBoard();
      // An empty board is far more likely a hiccup than every job closing at once.
      if (Object.keys(jobs).length === 0) return cached;
      const board: BoardCache = { fetchedAt: Date.now(), jobs };
      await setBoardCache(board);
      await reconcile(board);
      return board;
    } catch (error) {
      console.warn("[scalearmy-tracker] board fetch failed", error);
      return cached;
    } finally {
      boardInFlight = null;
    }
  })();
  return boardInFlight;
}

async function setNewBadge(tabId: number | undefined, count: number): Promise<void> {
  if (tabId === undefined) return;
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#16a34a" });
  await chrome.action.setBadgeText({ tabId, text: count > 0 ? String(count) : "" });
}

async function handle(
  message: Message,
  sender: chrome.runtime.MessageSender,
): Promise<ResponseMap[Message["type"]]> {
  switch (message.type) {
    case "GET_BOARD": {
      const board = await getBoard();
      return { board: board?.jobs ?? null, jobs: await getJobs() };
    }

    case "MARK_SEEN": {
      const board = await getBoard();
      const updated = await updateJobs((jobs, now) => {
        const out: TrackedJobs = {};
        for (const listing of message.jobs) {
          out[listing.id] = jobs[listing.id] = upsertSeen(
            jobs[listing.id],
            listing.id,
            listing,
            board?.jobs[listing.id],
            now,
          );
        }
        return out;
      });
      await setNewBadge(sender.tab?.id, message.newOnPage).catch(() => {});
      return { jobs: updated };
    }

    case "MARK_OPENED": {
      const board = await getBoard();
      const job = await updateJobs((jobs, now) => {
        const boardJob = board?.jobs[message.id];
        if (!jobs[message.id] && !boardJob && !message.listing) return null;
        const next = upsertSeen(jobs[message.id], message.id, message.listing, boardJob, now);
        next.openedAt ??= now;
        return (jobs[message.id] = next);
      });
      return { job };
    }

    case "SET_APPLIED": {
      const board = await getBoard();
      const job = await updateJobs((jobs, now) => {
        const existing = jobs[message.id];
        const boardJob = board?.jobs[message.id];
        if (!existing && !boardJob && !message.listing) return null;
        const base = existing ?? upsertSeen(undefined, message.id, message.listing, boardJob, now);
        return (jobs[message.id] = {
          ...base,
          appliedAt: message.applied ? now : null,
          updatedAt: now,
        });
      });
      return { job };
    }

    case "DELETE_JOB": {
      await updateJobs((jobs) => {
        delete jobs[message.id];
      });
      return {};
    }

    case "IMPORT_JOBS": {
      return updateJobs((jobs) => {
        let added = 0;
        let merged = 0;
        for (const incoming of message.jobs) {
          if (jobs[incoming.id]) merged++;
          else added++;
          jobs[incoming.id] = mergeImported(jobs[incoming.id], incoming);
        }
        return { added, merged };
      });
    }
  }
}

chrome.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
  handle(message, sender)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((error: unknown) => {
      console.error(`[scalearmy-tracker] ${message?.type} failed`, error);
      sendResponse({ ok: false, error: String(error) } satisfies Response<Message["type"]>);
    });
  return true;
});
