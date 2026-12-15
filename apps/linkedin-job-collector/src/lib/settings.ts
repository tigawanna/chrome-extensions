import { getStored, onStoredChange, setStored } from "@repo/libs/chrome-storage";

const CAPTURE_ENABLED_KEY = "captureEnabled";

export function getCaptureEnabled(): Promise<boolean> {
  return getStored(CAPTURE_ENABLED_KEY, true);
}

export function setCaptureEnabled(enabled: boolean): Promise<void> {
  return setStored(CAPTURE_ENABLED_KEY, enabled);
}

export function onCaptureEnabledChange(listener: (enabled: boolean) => void): () => void {
  return onStoredChange<boolean>(CAPTURE_ENABLED_KEY, (value) => listener(value !== false));
}
