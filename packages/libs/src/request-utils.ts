// Request-related utility functions
import type { CapturedRequest, PageSession, DomainGroup } from "./types/request";
import { formatSize } from "./format";

function parseBody(body: string | null): unknown {
  if (!body) return null;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

/**
 * Build JSON summary of requests for copying.
 * With `includeBodies`, headers and full (untruncated) request/response bodies are included.
 */
export function buildRequestsSummaryJson(requests: CapturedRequest[], includeBodies = false) {
  return requests.map((r) => ({
    method: r.method,
    url: r.url,
    status: r.status,
    duration: `${r.duration.toFixed(0)}ms`,
    responseSize: formatSize(r.size),
    ...(r.requestSize > 0 && { requestPayloadSize: formatSize(r.requestSize) }),
    ...(includeBodies && {
      requestHeaders: r.requestHeaders,
      responseHeaders: r.responseHeaders,
      requestBody: parseBody(r.requestBody),
      responseBody:
        r.responseEncoding === "base64"
          ? `[base64 ${r.mimeType || "binary"}, ${formatSize(r.size)}]`
          : parseBody(r.responseBody),
    }),
  }));
}

/**
 * Build JSON summary of a page session
 */
export function buildPageSummaryJson(page: PageSession) {
  return {
    pageUrl: page.pageUrl,
    domain: page.domain,
    path: page.path,
    requestCount: page.requests?.length ?? 0,
    requests: (page.requests ?? []).slice(0, 10).map((r) => ({
      method: r.method,
      url: r.url,
      status: r.status,
      duration: `${r.duration.toFixed(0)}ms`,
    })),
    ...((page.requests?.length ?? 0) > 10 && {
      truncated: `... and ${(page.requests?.length ?? 0) - 10} more requests`,
    }),
  };
}

/**
 * Build JSON summary of a domain group
 */
export function buildDomainSummaryJson(domain: DomainGroup) {
  return {
    domain: domain.domain,
    totalRequests: domain.totalRequests,
    pages: domain.pages.map((p) => ({
      path: p.path,
      requestCount: p.requests?.length ?? 0,
      requests: (p.requests ?? []).slice(0, 5).map((r) => ({
        method: r.method,
        url: r.url,
        status: r.status,
      })),
      ...((p.requests?.length ?? 0) > 5 && {
        truncated: `... and ${(p.requests?.length ?? 0) - 5} more`,
      }),
    })),
  };
}

/**
 * Get unique HTTP methods from requests
 */
export function getUniqueMethods(requests: CapturedRequest[]): string[] {
  const methods = new Set(requests.map((r) => r.method));
  return Array.from(methods).sort();
}
