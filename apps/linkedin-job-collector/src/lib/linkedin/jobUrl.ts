/**
 * Job details show up either on a dedicated page (`/jobs/view/<id>` or the
 * guest `/jobs/view/<slug>-<id>`) or in the right-hand pane of search /
 * collections pages, which carry the selected job as `?currentJobId=<id>`.
 */
export function getJobIdFromUrl(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!/(^|\.)linkedin\.com$/.test(url.hostname)) return null;

  const current = url.searchParams.get("currentJobId");
  if (current && /^\d+$/.test(current)) return current;

  const match = url.pathname.match(/^\/jobs\/view\/(?:[^/]*?-)?(\d+)(?:\/|$)/);
  return match ? match[1] : null;
}

export function canonicalJobUrl(jobId: string): string {
  return `https://www.linkedin.com/jobs/view/${jobId}/`;
}
