import { compactAge, formatDateTime, postedTone, toMs } from "@/lib/format";
import { send, type Message } from "@/lib/messages";
import {
  getSettings,
  JOBS_KEY,
  onStorageKeyChange,
  SETTINGS_KEY,
  withDefaultSettings,
} from "@/lib/storage";
import type { BoardJob, ListingJob, Settings, TrackedJobs } from "@/types/job";

const JOB_SELECTOR = "a[data-sa-job]";
const FLUSH_MS = 300;

let settings: Settings;
let board: Record<string, BoardJob> = {};
let tracked: TrackedJobs = {};
/** Jobs already in storage when the page loaded; anything else seen on this page is new. */
let knownAtLoad = new Set<string>();
const revealed = new Map<string, HTMLAnchorElement>();
const pendingSeen = new Map<string, ListingJob>();
const originalOrder = new Map<Element, Element[]>();
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let contextAlive = true;

async function safeSend<M extends Message>(message: M) {
  if (!contextAlive) return null;
  try {
    return await send(message);
  } catch (error) {
    if (String(error).includes("Extension context invalidated")) contextAlive = false;
    console.debug("[scalearmy-tracker]", message.type, error);
    return null;
  }
}

function jobCards(): HTMLAnchorElement[] {
  return Array.from(document.querySelectorAll<HTMLAnchorElement>(JOB_SELECTOR));
}

function jobIdOf(card: HTMLAnchorElement): string | null {
  try {
    return new URL(card.href).searchParams.get("ashby_jid");
  } catch {
    return null;
  }
}

function listingOf(card: HTMLAnchorElement, id: string): ListingJob {
  const spans = Array.from(card.querySelectorAll("p span"), (s) => s.textContent?.trim() ?? "");
  return {
    id,
    title:
      card.dataset.title?.trim() || card.querySelector("strong")?.textContent?.trim() || "Untitled",
    department: card.dataset.department?.trim() || null,
    compensation: spans.find((s) => /\d/.test(s)) ?? null,
    url: card.href,
  };
}

function isTrackedDepartment(card: HTMLAnchorElement): boolean {
  const { trackedDepartments } = settings;
  return (
    trackedDepartments.length === 0 ||
    trackedDepartments.includes(card.dataset.department?.trim() ?? "")
  );
}

function pill(text: string, tone: string, title: string): HTMLSpanElement {
  const el = document.createElement("span");
  el.className = `sajt-pill sajt-pill--${tone}`;
  el.textContent = text;
  el.title = title;
  return el;
}

function appliedToggle(
  card: HTMLAnchorElement,
  id: string,
  appliedAt: number | null,
): HTMLSpanElement {
  const el = pill(
    appliedAt ? `✓ Applied ${compactAge(appliedAt)}` : "Mark applied",
    appliedAt ? "applied" : "action",
    appliedAt
      ? `Applied ${formatDateTime(appliedAt)} · click to undo`
      : "Remember that you applied to this job",
  );
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  const toggle = (event: Event) => {
    // The toggle lives inside the job card link.
    event.preventDefault();
    event.stopPropagation();
    void safeSend({ type: "SET_APPLIED", id, applied: !appliedAt, listing: listingOf(card, id) });
  };
  el.addEventListener("click", toggle);
  el.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") toggle(event);
  });
  return el;
}

function render(card: HTMLAnchorElement, id: string): void {
  const job = tracked[id];
  const postedAt = board[id]?.postedAt ?? job?.postedAt ?? null;
  const isNew = !knownAtLoad.has(id);
  const appliedAt = job?.appliedAt ?? null;

  const pills: HTMLElement[] = [];
  if (isNew) pills.push(pill("New", "new", "First time you've seen this job"));
  if (postedAt) {
    pills.push(
      pill(
        `Posted ${compactAge(postedAt)}`,
        postedTone(postedAt),
        `Posted ${formatDateTime(postedAt)}`,
      ),
    );
  }
  if (!isNew && job) {
    pills.push(
      pill(
        `Seen ${compactAge(job.firstSeenAt)}`,
        "seen",
        `First seen ${formatDateTime(job.firstSeenAt)} · last seen ${formatDateTime(job.lastSeenAt)}`,
      ),
    );
  }
  if (job?.openedAt) pills.push(pill("Opened", "seen", `Opened ${formatDateTime(job.openedAt)}`));
  pills.push(appliedToggle(card, id, appliedAt));

  let meta = card.querySelector<HTMLElement>(":scope .sajt-meta");
  if (!meta) {
    meta = document.createElement("span");
    meta.className = "sajt-meta";
    (card.firstElementChild ?? card).appendChild(meta);
  }
  meta.replaceChildren(...pills);
  card.classList.toggle("sajt-new", isNew);
  card.classList.toggle("sajt-applied", appliedAt !== null);
}

function unrender(card: HTMLAnchorElement): void {
  card.querySelector(":scope .sajt-meta")?.remove();
  card.classList.remove("sajt-new", "sajt-applied");
}

function newOnPageCount(): number {
  let count = 0;
  for (const id of revealed.keys()) if (!knownAtLoad.has(id)) count++;
  return count;
}

async function flush(): Promise<void> {
  if (pendingSeen.size === 0) return;
  const jobs = Array.from(pendingSeen.values());
  pendingSeen.clear();
  const response = await safeSend({ type: "MARK_SEEN", jobs, newOnPage: newOnPageCount() });
  if (!response) return;
  Object.assign(tracked, response.jobs);
  for (const id of Object.keys(response.jobs)) {
    const card = revealed.get(id);
    if (card) render(card, id);
  }
}

function reveal(card: HTMLAnchorElement): void {
  const id = jobIdOf(card);
  if (!id || revealed.has(id)) return;
  revealed.set(id, card);
  render(card, id);
  pendingSeen.set(id, listingOf(card, id));
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => void flush(), FLUSH_MS);
}

/** Only cards actually on screen count: collapsed groups and filtered-out jobs never intersect. */
const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const card = entry.target as HTMLAnchorElement;
      if (!entry.isIntersecting || !card.checkVisibility()) continue;
      observer.unobserve(card);
      reveal(card);
    }
  },
  { threshold: 0.5 },
);

/**
 * Re-observing forces a fresh intersection check, which is needed after a group opens or a
 * filter changes because the observer doesn't always report visibility changes inside <details>.
 */
function observePending(): void {
  for (const card of jobCards()) {
    const id = jobIdOf(card);
    if (!id || revealed.has(id) || !isTrackedDepartment(card)) continue;
    observer.unobserve(card);
    observer.observe(card);
  }
}

function sortGroups(): void {
  const containers = new Set(
    jobCards()
      .map((card) => card.parentElement)
      .filter((p): p is HTMLElement => !!p),
  );
  for (const container of containers) {
    if (!originalOrder.has(container)) {
      originalOrder.set(
        container,
        Array.from(container.querySelectorAll(`:scope > ${JOB_SELECTOR}`)),
      );
    }
    const original = originalOrder.get(container)!;
    const postedMs = (card: Element) => {
      const id = jobIdOf(card as HTMLAnchorElement);
      return (id && toMs(board[id]?.postedAt ?? tracked[id]?.postedAt)) || 0;
    };
    const ordered = settings.sortByPosted
      ? [...original].sort((a, b) => postedMs(b) - postedMs(a))
      : original;
    container.append(...ordered);
  }
}

function applySettings(next: Settings): void {
  settings = next;
  for (const [id, card] of revealed) {
    if (!isTrackedDepartment(card)) {
      unrender(card);
      revealed.delete(id);
    }
  }
  sortGroups();
  observePending();
}

function markOpenedJob(): void {
  const id = new URLSearchParams(location.search).get("ashby_jid");
  if (!id) return;
  const card = jobCards().find((c) => jobIdOf(c) === id);
  void safeSend({ type: "MARK_OPENED", id, listing: card ? listingOf(card, id) : null });
}

async function start(): Promise<void> {
  // Job detail pages replace the board with the Ashby embed.
  markOpenedJob();
  if (!document.querySelector("[data-sa-careers-board]")) return;

  settings = await getSettings();
  const response = await safeSend({ type: "GET_BOARD" });
  board = response?.board ?? {};
  tracked = response?.jobs ?? {};
  knownAtLoad = new Set(Object.keys(tracked));

  sortGroups();
  observePending();

  document.addEventListener("toggle", observePending, true);
  // The site's own filter listeners sit on the controls, so these bubble up after it has applied the filter.
  document.addEventListener("input", observePending);
  document.addEventListener("change", observePending);

  onStorageKeyChange<TrackedJobs>(JOBS_KEY, (jobs) => {
    tracked = jobs ?? {};
    for (const [id, card] of revealed) render(card, id);
  });
  onStorageKeyChange<Partial<Settings>>(SETTINGS_KEY, (value) =>
    applySettings(withDefaultSettings(value)),
  );
}

void start();
