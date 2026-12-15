import { upsertJob } from "@/db/jobs";
import type { SaveJobMessage, SaveJobResponse } from "@/types/job";

const BADGE_CLEAR_MS = 4_000;

async function flashBadge(tabId: number, status: "created" | "updated"): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: status === "created" ? "#16a34a" : "#525252",
  });
  await chrome.action.setBadgeText({ tabId, text: status === "created" ? "NEW" : "✓" });
  setTimeout(() => {
    chrome.action.setBadgeText({ tabId, text: "" }).catch(() => {});
  }, BADGE_CLEAR_MS);
}

chrome.runtime.onMessage.addListener((message: SaveJobMessage, sender, sendResponse) => {
  if (message?.type !== "SAVE_JOB") return undefined;

  upsertJob(message.job, { isRefresh: message.isRefresh })
    .then(async (status) => {
      const tabId = sender.tab?.id;
      if (tabId !== undefined && status !== "unchanged" && !message.isRefresh) {
        await flashBadge(tabId, status).catch(() => {});
      }
      sendResponse({ ok: true, status } satisfies SaveJobResponse);
    })
    .catch((error: unknown) => {
      console.error("Failed to save job", error);
      sendResponse({ ok: false, error: String(error) } satisfies SaveJobResponse);
    });

  return true;
});
