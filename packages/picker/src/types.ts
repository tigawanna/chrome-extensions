export type OutputFormat = "selector" | "context" | "full";

export type PickMode = "single" | "multi";

export interface PickRecord {
  id: string;
  format: OutputFormat;
  output: string;
  selector: string;
  tag: string;
  text: string;
  pageUrl: string;
  createdAt: number;
}

declare global {
  interface Window {
    /** Set by a loader (IIFE injection) before `embed` starts. Internal. */
    __selectorXRayMode?: PickMode;
    /** True while a picker is running. Internal. */
    __selectorXRayActive?: boolean;
    /** Exits the running picker. Internal, used by the extension's command toggle. */
    __selectorXRayToggle?: () => void;
  }
}
