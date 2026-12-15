import { getStored, onStoredChange, setStored } from "@repo/libs/chrome-storage";
import type { OutputFormat, PickRecord } from "./types";

const FORMAT_KEY = "format";
const HISTORY_KEY = "picks";
const LOCAL_PREFIX = "selector-x-ray:";
export const HISTORY_LIMIT = 10;

// The same picker runs inside the extension (chrome.storage) and inside any
// webview during development (localStorage), so storage is behind this adapter.

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && !!chrome.storage?.local;
}

function localKey(key: string): string {
  return `${LOCAL_PREFIX}${key}`;
}

async function getValue<T>(key: string, fallback: T): Promise<T> {
  if (hasChromeStorage()) return getStored(key, fallback);
  const raw = localStorage.getItem(localKey(key));
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function setValue<T>(key: string, value: T): Promise<void> {
  if (hasChromeStorage()) return setStored(key, value);
  localStorage.setItem(localKey(key), JSON.stringify(value));
}

function onValueChange<T>(key: string, listener: (value: T | undefined) => void): () => void {
  if (hasChromeStorage()) return onStoredChange(key, listener);
  const handler = (event: StorageEvent) => {
    if (event.key !== localKey(key)) return;
    try {
      listener(event.newValue === null ? undefined : (JSON.parse(event.newValue) as T));
    } catch {
      listener(undefined);
    }
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}

export function getFormat(): Promise<OutputFormat> {
  return getValue<OutputFormat>(FORMAT_KEY, "context");
}

export function setFormat(format: OutputFormat): Promise<void> {
  return setValue(FORMAT_KEY, format);
}

export function onFormatChange(listener: (format: OutputFormat | undefined) => void): () => void {
  return onValueChange(FORMAT_KEY, listener);
}

export function getHistory(): Promise<PickRecord[]> {
  return getValue<PickRecord[]>(HISTORY_KEY, []);
}

export function onHistoryChange(listener: (history: PickRecord[] | undefined) => void): () => void {
  return onValueChange(HISTORY_KEY, listener);
}

export async function pushHistory(record: PickRecord): Promise<void> {
  const history = [record, ...(await getHistory())].slice(0, HISTORY_LIMIT);
  await setValue(HISTORY_KEY, history);
}

export function clearHistory(): Promise<void> {
  return setValue(HISTORY_KEY, []);
}
