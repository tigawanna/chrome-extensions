// Shared contract between the always-loaded DevTools page (devtools.ts) and the lazily-loaded panel.
// Chrome only loads the panel document when its tab is first opened, so the DevTools page owns
// the network listeners and buffers requests until the panel subscribes.

export interface BufferedRequest {
  har: chrome.devtools.network.Request;
  pageUrl: string;
  content: string | null;
  encoding: string | null;
}

export interface BridgeHandlers {
  onRequest: (entry: BufferedRequest) => void;
  onNavigate: (url: string) => void;
}

export interface DevtoolsBridge {
  /** Replays buffered requests to the subscriber, then streams new ones. */
  subscribe: (handlers: BridgeHandlers) => () => void;
  getPageUrl: () => string;
}

export const BRIDGE_READY_EVENT = "requests-visualizer-bridge-ready";

/** HAR `_resourceType` values the extension captures; everything else is dropped before fetching bodies. */
export const CAPTURED_RESOURCE_TYPES = ["xhr", "fetch", "document", "script", "image"];

declare global {
  interface Window {
    __requestsVisualizerBridge?: DevtoolsBridge;
  }
}
