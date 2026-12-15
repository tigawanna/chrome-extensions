/**
 * Typed helpers over `chrome.storage.local` so every extension reads and
 * writes settings the same way.
 */

export async function getStored<T>(key: string, fallback: T): Promise<T> {
  const stored = await chrome.storage.local.get(key);
  return (stored[key] as T | undefined) ?? fallback;
}

export async function setStored<T>(key: string, value: T): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

/** Subscribe to one storage key; returns the unsubscribe function. */
export function onStoredChange<T>(
  key: string,
  listener: (value: T | undefined) => void,
): () => void {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "local" && key in changes) listener(changes[key].newValue as T | undefined);
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
