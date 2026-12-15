import {
  BRIDGE_READY_EVENT,
  CAPTURED_RESOURCE_TYPES,
  type BridgeHandlers,
  type BufferedRequest,
  type DevtoolsBridge,
} from "@/lib/devtools-bridge";

const MAX_PENDING = 1000;

let pageUrl = "unknown";
let subscriber: BridgeHandlers | null = null;
const pending: BufferedRequest[] = [];

chrome.devtools.inspectedWindow.eval("window.location.href", (result, error) => {
  if (error || typeof result !== "string") return;
  pageUrl = result;
  for (const entry of pending) {
    if (entry.pageUrl === "unknown") entry.pageUrl = result;
  }
});

chrome.devtools.network.onRequestFinished.addListener((har) => {
  if (!CAPTURED_RESOURCE_TYPES.includes(har._resourceType?.toLowerCase() ?? "")) return;
  const requestPageUrl = pageUrl;
  // Fetch the body now: DevTools may discard it on navigation before the panel is opened.
  har.getContent((content, encoding) => {
    const entry: BufferedRequest = {
      har,
      pageUrl: requestPageUrl,
      content: content ?? null,
      encoding: encoding || null,
    };
    if (subscriber) {
      subscriber.onRequest(entry);
      return;
    }
    pending.push(entry);
    if (pending.length > MAX_PENDING) pending.shift();
  });
});

chrome.devtools.network.onNavigated.addListener((url) => {
  pageUrl = url;
  subscriber?.onNavigate(url);
});

const bridge: DevtoolsBridge = {
  subscribe(handlers) {
    subscriber = handlers;
    if (pageUrl !== "unknown") handlers.onNavigate(pageUrl);
    for (const entry of pending.splice(0)) handlers.onRequest(entry);
    return () => {
      if (subscriber === handlers) subscriber = null;
    };
  },
  getPageUrl: () => pageUrl,
};

chrome.devtools.panels.create("Requests Visualizer", "", "src/devtools/panel.html", (panel) => {
  panel.onShown.addListener((panelWindow) => {
    const win = panelWindow as Window;
    if (win.__requestsVisualizerBridge === bridge) return;
    win.__requestsVisualizerBridge = bridge;
    win.dispatchEvent(new Event(BRIDGE_READY_EVENT));
  });
});
