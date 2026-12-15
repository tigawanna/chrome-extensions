// Entry for the prebuilt IIFE (`picker.js`): a loader sets the mode on
// `window`, injects this file, and the picker starts immediately.
import { startPicker } from "./picker";

const mode = window.__selectorXRayMode === "multi" ? "multi" : "single";
delete window.__selectorXRayMode;
startPicker({ mode });
