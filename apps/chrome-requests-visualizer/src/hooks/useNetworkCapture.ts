import { useEffect, useRef } from "react";
import type { CapturedRequest, ResourceType } from "@repo/libs/types/request";
import {
  BRIDGE_READY_EVENT,
  type BridgeHandlers,
  type BufferedRequest,
} from "@/lib/devtools-bridge";

type AddRequestFn = (request: Omit<CapturedRequest, "id" | "urlPattern">) => CapturedRequest;
type OnNavigateFn = (newUrl: string) => void;

function parseHeaders(
  headers: chrome.devtools.network.Request["request"]["headers"],
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const header of headers) {
    result[header.name.toLowerCase()] = header.value;
  }
  return result;
}

function getCurrentPageUrl(): Promise<string> {
  return new Promise((resolve) => {
    if (typeof chrome !== "undefined" && chrome.devtools?.inspectedWindow) {
      chrome.devtools.inspectedWindow.eval("window.location.href", (result, error) => {
        if (error || typeof result !== "string") {
          resolve("unknown");
        } else {
          resolve(result);
        }
      });
    } else {
      resolve("unknown");
    }
  });
}

function captureRequest(
  { har, pageUrl, content, encoding }: BufferedRequest,
  addRequest: AddRequestFn,
) {
  const resourceType = har._resourceType?.toLowerCase() ?? "";
  const mappedType: ResourceType =
    resourceType === "xhr" || resourceType === "fetch" ? "api" : (resourceType as ResourceType);

  const request: Omit<CapturedRequest, "id" | "urlPattern"> = {
    url: har.request.url,
    method: har.request.method,
    status: har.response.status,
    statusText: har.response.statusText,
    requestHeaders: parseHeaders(har.request.headers),
    responseHeaders: parseHeaders(har.response.headers),
    requestBody: har.request.postData?.text ?? null,
    responseBody: content,
    responseEncoding: encoding,
    mimeType: har.response.content.mimeType ?? "",
    startTime: new Date(har.startedDateTime).getTime(),
    endTime: new Date(har.startedDateTime).getTime() + har.time,
    duration: har.time,
    size: har.response.content.size,
    requestSize:
      har.request.bodySize > 0 ? har.request.bodySize : (har.request.postData?.text?.length ?? 0),
    type: mappedType,
    initiator: typeof har._initiator === "object" ? (har._initiator?.type ?? "unknown") : "unknown",
    pageUrl,
  };

  addRequest(request);
}

export function useNetworkCapture(addRequest: AddRequestFn, onNavigate: OnNavigateFn) {
  const addRequestRef = useRef(addRequest);
  const onNavigateRef = useRef(onNavigate);

  useEffect(() => {
    addRequestRef.current = addRequest;
    onNavigateRef.current = onNavigate;
  });

  useEffect(() => {
    const handlers: BridgeHandlers = {
      onRequest: (entry) => captureRequest(entry, (r) => addRequestRef.current(r)),
      onNavigate: (url) => onNavigateRef.current(url),
    };
    let unsubscribe: (() => void) | undefined;

    const attach = () => {
      const bridge = window.__requestsVisualizerBridge;
      if (!bridge || unsubscribe) return;
      unsubscribe = bridge.subscribe(handlers);
    };

    void getCurrentPageUrl().then(handlers.onNavigate);
    attach();
    window.addEventListener(BRIDGE_READY_EVENT, attach);

    return () => {
      window.removeEventListener(BRIDGE_READY_EVENT, attach);
      unsubscribe?.();
    };
  }, []);
}
