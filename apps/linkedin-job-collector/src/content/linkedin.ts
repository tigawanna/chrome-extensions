import { detailPaneJobId, extractJob } from "@/lib/linkedin/extract";
import { getJobIdFromUrl } from "@/lib/linkedin/jobUrl";
import { getCaptureEnabled, onCaptureEnabledChange } from "@/lib/settings";
import type { ExtractedJob, SaveJobMessage, SaveJobResponse } from "@/types/job";

const POLL_MS = 600;
const GIVE_UP_AFTER_MS = 20_000;
/** Insights like salary and skills often render a few seconds after the description. */
const REFRESH_AFTER_MS = 4_000;

let captureEnabled = true;
let activeJobId: string | null = null;
let lastUrl = "";
let timer: ReturnType<typeof setTimeout> | undefined;
let contextAlive = true;
/** Last saved capture, used to recognise a detail pane still showing the previous job after the URL changed. */
let lastSaved: { jobId: string; descriptionText: string } | null = null;

function signature(job: ExtractedJob): string {
  return JSON.stringify({ ...job, pageUrl: undefined });
}

function isStale(job: ExtractedJob): boolean {
  const renderedJobId = detailPaneJobId(document);
  if (renderedJobId) return renderedJobId !== job.externalId;
  if (!lastSaved || lastSaved.jobId === job.externalId) return false;
  return lastSaved.descriptionText === job.descriptionText;
}

async function save(job: ExtractedJob, isRefresh: boolean): Promise<void> {
  if (!contextAlive) return;
  const message: SaveJobMessage = { type: "SAVE_JOB", job, isRefresh };
  try {
    const response: SaveJobResponse = await chrome.runtime.sendMessage(message);
    if (!response?.ok) console.warn("[job-collector] save failed", response?.error);
  } catch (error) {
    // Extension was reloaded or updated; this orphaned script can no longer reach it.
    contextAlive = false;
    stop();
    console.debug("[job-collector] extension context gone", error);
  }
}

function capture(jobId: string): void {
  const startedAt = Date.now();
  let previousSignature: string | null = null;

  const tick = () => {
    if (activeJobId !== jobId || !captureEnabled) return;

    const job = extractJob(document, jobId);
    if (job && !isStale(job)) {
      const sig = signature(job);
      // Two identical reads in a row means rendering has settled.
      if (sig === previousSignature) {
        lastSaved = { jobId, descriptionText: job.descriptionText };
        void save(job, false);
        timer = setTimeout(() => refresh(jobId, sig), REFRESH_AFTER_MS);
        return;
      }
      previousSignature = sig;
    }

    if (Date.now() - startedAt < GIVE_UP_AFTER_MS) {
      timer = setTimeout(tick, POLL_MS);
    }
  };

  tick();
}

function refresh(jobId: string, savedSignature: string): void {
  if (activeJobId !== jobId || !captureEnabled) return;
  const job = extractJob(document, jobId);
  if (job && signature(job) !== savedSignature) {
    lastSaved = { jobId, descriptionText: job.descriptionText };
    void save(job, true);
  }
}

function checkUrl(): void {
  if (!contextAlive || location.href === lastUrl) return;
  lastUrl = location.href;

  const jobId = getJobIdFromUrl(location.href);
  if (jobId === activeJobId) return;

  clearTimeout(timer);
  activeJobId = jobId;
  if (jobId && captureEnabled) capture(jobId);
}

let urlPoll: ReturnType<typeof setInterval> | undefined;

function stop(): void {
  clearTimeout(timer);
  clearInterval(urlPoll);
}

async function start(): Promise<void> {
  captureEnabled = await getCaptureEnabled();
  onCaptureEnabledChange((enabled) => {
    captureEnabled = enabled;
    if (enabled) {
      // Re-evaluate the current page as a fresh view.
      activeJobId = null;
      lastUrl = "";
      checkUrl();
    }
  });

  // LinkedIn is a SPA; the Navigation API catches most route changes instantly, polling covers the rest.
  const nav = (window as Window & { navigation?: EventTarget }).navigation;
  nav?.addEventListener("navigatesuccess", checkUrl);
  urlPoll = setInterval(checkUrl, 1000);
  checkUrl();
}

void start();
